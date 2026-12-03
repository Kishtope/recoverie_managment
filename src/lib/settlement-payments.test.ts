import { beforeEach, expect, mock, test } from "bun:test";

// Fake tables: the reconciliation's queries are answered from these rows, and its update is applied to them.
type Offer = { id: string; loanId: string; status: string; requestedAmount: number; decidedAt: Date | null; validTill: Date | null; completedAt?: Date; recoveredAmount?: number };
type Pay = { loanId: string; amount: number; paidOn: string };
let offers: Offer[] = [];
let payments: Pay[] = [];
const audits: string[] = [];

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);
const money = (n: number) => ({ toNumber: () => n });

const notified: string[] = [];
mock.module("@/lib/settlement-notify", () => ({ notifySettlementEvent: async (type: string) => void notified.push(type) }));
mock.module("@/lib/audit", () => ({ SYSTEM_ACTOR: "system", logAudit: async (user: string, action: string, _e: string, id?: string) => void audits.push(`${user}:${action}:${id}`) }));
mock.module("@/lib/prisma", () => ({
  prisma: {
    settlement: {
      findMany: async ({ where }: { where: { loanId: { in: string[] } } }) =>
        offers
          .filter((o) => where.loanId.in.includes(o.loanId) && (o.status === "APPROVED" || (o.status === "EXPIRED" && o.validTill !== null)))
          .map((o) => ({ ...o, requestedAmount: money(o.requestedAmount) })),
      updateMany: async ({ where, data }: { where: { id: string; status: { in: string[] } }; data: { status: string; completedAt: Date; recoveredAmount: number } }) => {
        const hit = offers.filter((o) => o.id === where.id && where.status.in.includes(o.status));
        hit.forEach((o) => Object.assign(o, data));
        return { count: hit.length };
      },
    },
    payment: {
      findMany: async ({ where }: { where: { loanId: { in: string[] }; paidOn: { gte: Date } } }) =>
        payments.filter((p) => where.loanId.in.includes(p.loanId) && day(p.paidOn) >= where.paidOn.gte).map((p) => ({ loanId: p.loanId, amount: money(p.amount), paidOn: day(p.paidOn) })),
    },
  },
}));
const { completeSettlementsFor } = await import("./settlement-payments");

// Offer for 35,000 approved on 1 Dec (IST, 10:00), valid till 8 Dec.
const offer = (over: Partial<Offer> = {}): Offer => ({ id: "S1", loanId: "L1", status: "APPROVED", requestedAmount: 35000, decidedAt: new Date("2026-12-01T04:30:00Z"), validTill: day("2026-12-08"), ...over });
const status = (id = "S1") => offers.find((o) => o.id === id)?.status;

beforeEach(() => {
  offers = [offer()];
  payments = [];
  audits.length = 0;
  notified.length = 0;
});

test("a payment that covers the agreed amount completes the offer, with today's date", async () => {
  payments = [{ loanId: "L1", amount: 35000, paidOn: "2026-12-03" }];
  expect(await completeSettlementsFor(["L1"], { today: "2026-12-03" })).toEqual({ completed: 1 });
  expect(status()).toBe("COMPLETED");
  expect(offers[0].completedAt).toEqual(day("2026-12-03"));
  expect(notified).toEqual(["SETTLEMENT_COMPLETED"]);
  expect(offers[0].recoveredAmount).toBe(35000); // what was actually paid, kept for the recovered-vs-waived report
});

test("a smaller payment leaves it open; two payments that add up complete it", async () => {
  payments = [{ loanId: "L1", amount: 20000, paidOn: "2026-12-02" }];
  expect((await completeSettlementsFor(["L1"])).completed).toBe(0);
  expect(status()).toBe("APPROVED");
  payments.push({ loanId: "L1", amount: 15000, paidOn: "2026-12-05" });
  expect((await completeSettlementsFor(["L1"])).completed).toBe(1);
});

test("payments before approval or after the deadline do not count; the approval day and the deadline day do", async () => {
  payments = [{ loanId: "L1", amount: 35000, paidOn: "2026-11-30" }];
  expect((await completeSettlementsFor(["L1"])).completed).toBe(0);
  payments = [{ loanId: "L1", amount: 35000, paidOn: "2026-12-09" }];
  expect((await completeSettlementsFor(["L1"])).completed).toBe(0);
  payments = [{ loanId: "L1", amount: 20000, paidOn: "2026-12-01" }, { loanId: "L1", amount: 15000, paidOn: "2026-12-08" }];
  expect((await completeSettlementsFor(["L1"])).completed).toBe(1);
});

test("an expired offer is completed by a payment dated in time that arrives late", async () => {
  offers = [offer({ status: "EXPIRED" })];
  payments = [{ loanId: "L1", amount: 35000, paidOn: "2026-12-07" }];
  expect((await completeSettlementsFor(["L1"])).completed).toBe(1);
  expect(status()).toBe("COMPLETED");
});

test("a late payment cannot revive an expired offer", async () => {
  offers = [offer({ status: "EXPIRED" })];
  payments = [{ loanId: "L1", amount: 35000, paidOn: "2026-12-10" }];
  expect((await completeSettlementsFor(["L1"])).completed).toBe(0);
  expect(status()).toBe("EXPIRED");
});

test("pending, rejected and completed offers are never touched, and other loans are ignored", async () => {
  offers = [offer({ id: "P", status: "PENDING" }), offer({ id: "R", status: "REJECTED" }), offer({ id: "C", status: "COMPLETED" }), offer({ id: "O", loanId: "L2" })];
  payments = [{ loanId: "L1", amount: 99999, paidOn: "2026-12-03" }, { loanId: "L2", amount: 99999, paidOn: "2026-12-03" }];
  expect((await completeSettlementsFor(["L1"])).completed).toBe(0);
  expect(offers.map((o) => o.status)).toEqual(["PENDING", "REJECTED", "COMPLETED", "APPROVED"]);
});

test("running again completes nothing more, and the audit names the user, or the system when none", async () => {
  payments = [{ loanId: "L1", amount: 35000, paidOn: "2026-12-03" }];
  await completeSettlementsFor(["L1"]);
  expect(audits).toEqual(["system:settlement.complete:S1"]); // no user (the morning job): the system actor
  offers = [offer()];
  audits.length = 0;
  await completeSettlementsFor(["L1"], { userId: "u1" });
  expect(audits).toEqual(["u1:settlement.complete:S1"]);
  expect((await completeSettlementsFor(["L1"], { userId: "u1" })).completed).toBe(0);
  expect(audits).toHaveLength(1);
});
