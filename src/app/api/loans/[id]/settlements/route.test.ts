import { beforeEach, expect, mock, test } from "bun:test";
import { NextResponse } from "next/server";
import { addDays, todayIst } from "@/lib/dates";

// Fakes: the signed-in user and one case; each test sets the case state it needs.
let role = "AGENT";
type Offer = { status: string; validTill: Date | null };
let loan: { status: string; overdueAmount: { toNumber: () => number } | null; escalatedAt: Date | null; customer: { doNotCall: boolean }; settlements: Offer[] } | null;
const created: unknown[] = [];
const audits: string[] = [];

mock.module("@/lib/auth", () => ({
  requireUser: async (roles?: string[]) => (roles && !roles.includes(role) ? { error: NextResponse.json({ error: "no" }, { status: 403 }) } : { user: { id: "u1", role } }),
  ownCaseWhere: () => ({}),
}));
mock.module("@/lib/audit", () => ({ logAudit: async (_u: string, action: string) => void audits.push(action) }));
mock.module("@/lib/prisma", () => ({
  prisma: {
    loan: { findFirst: async () => loan },
    settlement: { create: async (args: unknown) => (created.push(args), { id: "S1" }) },
  },
}));
const { POST } = await import("./route");

const post = async (body: unknown = { requestedAmount: 7000 }) =>
  (await POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id: "L1" }) })) as Response;
const day = (offset: number) => new Date(`${addDays(todayIst(), offset)}T00:00:00.000Z`);
const open = (over: Partial<NonNullable<typeof loan>> = {}) => ({ status: "ACTIVE", overdueAmount: { toNumber: () => 10000 }, escalatedAt: null, customer: { doNotCall: false }, settlements: [], ...over });

beforeEach(() => {
  role = "AGENT";
  loan = open();
  created.length = audits.length = 0;
});

test("only the owning agent or recruiter can ask (403 for supervisors)", async () => {
  role = "MANAGER";
  expect((await post()).status).toBe(403);
});

test("a normal request is saved with the waiver worked out, and audited", async () => {
  expect((await post()).status).toBe(201);
  expect(created[0]).toMatchObject({ data: { loanId: "L1", requestedById: "u1", requestedAmount: 7000, waiverAmount: 3000 } });
  expect(audits).toEqual(["settlement.request"]);
});

test("compliance: a do-not-call customer or a disputed case gets no offer", async () => {
  loan = open({ customer: { doNotCall: true } });
  const res = await post();
  expect(res.status).toBe(409);
  expect((await res.json()).error).toContain("do-not-call");
  loan = open({ escalatedAt: new Date() });
  expect((await post()).status).toBe(409);
  expect(created).toHaveLength(0);
  // Each blocked attempt is audited, with the reason.
  expect(audits).toEqual(["settlement.request_blocked", "settlement.request_blocked"]);
});

test("a closed loan, a missing case and a bad offer are refused", async () => {
  loan = open({ status: "CLOSED" });
  expect((await post()).status).toBe(409);
  loan = null;
  expect((await post()).status).toBe(404);
  loan = open();
  expect((await post({ requestedAmount: 10000 })).status).toBe(400); // nothing waived
  expect(created).toHaveLength(0);
});

test("one open offer at a time: waiting or still-live approved blocks a new one", async () => {
  loan = open({ settlements: [{ status: "PENDING", validTill: null }] });
  expect((await post()).status).toBe(409);
  loan = open({ settlements: [{ status: "APPROVED", validTill: day(3) }] });
  const res = await post();
  expect(res.status).toBe(409);
  expect((await res.json()).error).toContain("approved settlement is still open");
  loan = open({ settlements: [{ status: "APPROVED", validTill: null }] }); // no deadline never lapses
  expect((await post()).status).toBe(409);
});

test("after an approved offer's deadline passed, a new request is allowed", async () => {
  loan = open({ settlements: [{ status: "APPROVED", validTill: day(-1) }] });
  expect((await post()).status).toBe(201);
});
