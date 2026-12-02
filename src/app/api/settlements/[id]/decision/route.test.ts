import { beforeEach, expect, mock, test } from "bun:test";
import { NextResponse } from "next/server";
import { addDays, todayIst } from "@/lib/dates";

// Fakes: one settlement; a Manager's limit is 20%. The overdue was 10,000: waiver 1,500 (15%) or 3,000 (30%).
let role = "MANAGER";
type Loan = { dpd: number | null; escalatedAt: Date | null; customer: { doNotCall: boolean } };
let loan: Loan;
let settlement: { status: string; waiverAmount: { toNumber: () => number }; requestedAmount: { toNumber: () => number }; loanId: string; loan: Loan } | null;
let updateCount = 1;
let limits: Record<string, number | null> | null = null;
const updates: unknown[] = [];
const audits: string[] = [];

// Deadlines relative to today (Indian time), as the route validates them.
const inDays = (n: number) => addDays(todayIst(), n);

const settle = (waiver: number, status = "PENDING") => ({ status, waiverAmount: { toNumber: () => waiver }, requestedAmount: { toNumber: () => 10000 - waiver }, loanId: "L1", loan });

mock.module("@/lib/auth", () => ({
  requireUser: async (roles?: string[]) => (roles && !roles.includes(role) ? { error: NextResponse.json({ error: "no" }, { status: 403 }) } : { user: { id: "u1", role } }),
  loanScopeWhere: () => ({}),
}));
const notified: string[] = [];
mock.module("@/lib/settlement-notify", () => ({ notifySettlementEvent: async (type: string) => void notified.push(type) }));
mock.module("@/lib/audit", () => ({ logAudit: async (_u: string, action: string) => void audits.push(action) }));
mock.module("@/lib/prisma", () => ({
  prisma: {
    // Default Manager limit: 20%, no per-DPD limits unless a test sets `limits`.
    appSetting: { findUnique: async ({ where }: { where: { key: string } }) => (where.key === "settlement.dpdLimits" && limits ? { value: limits } : null) },
    settlement: {
      findFirst: async () => settlement,
      updateMany: async ({ data }: { data: unknown }) => (updates.push(data), { count: updateCount }),
    },
  },
}));
const { POST } = await import("./route");

const post = async (body: unknown) =>
  (await POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id: "S1" }) })) as Response;

beforeEach(() => {
  role = "MANAGER";
  limits = null;
  loan = { dpd: 45, escalatedAt: null, customer: { doNotCall: false } };
  settlement = settle(1500);
  updateCount = 1;
  updates.length = 0;
  audits.length = 0;
  notified.length = 0;
});

test("an agent cannot decide (403)", async () => {
  role = "AGENT";
  expect((await post({ decision: "APPROVED", validTill: inDays(7) })).status).toBe(403);
});

test("a Manager approves a waiver within the limit", async () => {
  expect((await post({ decision: "APPROVED", note: "ok", validTill: inDays(7) })).status).toBe(200);
  expect(updates).toEqual([expect.objectContaining({ status: "APPROVED", decisionNote: "ok", validTill: new Date(`${inDays(7)}T00:00:00.000Z`) })]);
  expect(audits).toEqual(["settlement.approve"]);
  expect(notified).toEqual(["SETTLEMENT_APPROVED"]); // the agent who asked hears about it
});

test("a Manager cannot approve a waiver above the limit, but can reject it; an Admin can approve it", async () => {
  settlement = settle(3000);
  const res = await post({ decision: "APPROVED", validTill: inDays(7) });
  expect(res.status).toBe(403);
  expect((await res.json()).error).toContain("Admin");
  expect(updates).toHaveLength(0);
  expect((await post({ decision: "REJECTED" })).status).toBe(200);
  role = "ADMIN";
  expect((await post({ decision: "APPROVED", validTill: inDays(7) })).status).toBe(200);
});

test("an already decided request is a 409, also when two people decide at once", async () => {
  settlement = settle(1500, "APPROVED");
  expect((await post({ decision: "REJECTED" })).status).toBe(409);
  settlement = settle(1500);
  updateCount = 0; // someone else got there between the read and the write
  expect((await post({ decision: "APPROVED", validTill: inDays(7) })).status).toBe(409);
  expect(audits).toHaveLength(0);
});

test("approving needs a deadline that is today or later and at most 60 days away", async () => {
  expect((await post({ decision: "APPROVED" })).status).toBe(400); // missing
  expect((await post({ decision: "APPROVED", validTill: inDays(-1) })).status).toBe(400); // past
  expect((await post({ decision: "APPROVED", validTill: inDays(61) })).status).toBe(400); // too far
  expect((await post({ decision: "APPROVED", validTill: "soon" })).status).toBe(400); // not a date
  expect(updates).toHaveLength(0);
  expect((await post({ decision: "APPROVED", validTill: inDays(0) })).status).toBe(200); // last day may be today
  expect((await post({ decision: "APPROVED", validTill: inDays(60) })).status).toBe(200);
});

test("rejecting needs no deadline and stores none", async () => {
  expect((await post({ decision: "REJECTED" })).status).toBe(200);
  expect(updates).toEqual([expect.objectContaining({ status: "REJECTED", validTill: null })]);
  expect(notified).toEqual(["SETTLEMENT_REJECTED"]);
});

test("the Manager limit follows the case's DPD bucket, falling back to the general limit", async () => {
  limits = { "0-30": null, "31-60": null, "61-90": null, "90+": 40 };
  loan = { dpd: 120, escalatedAt: null, customer: { doNotCall: false } };
  settlement = settle(3000); // 30% waiver
  expect((await post({ decision: "APPROVED", validTill: inDays(7) })).status).toBe(200); // DPD 90+ allows 40%
  loan = { dpd: 20, escalatedAt: null, customer: { doNotCall: false } };
  settlement = settle(3000);
  const res = await post({ decision: "APPROVED", validTill: inDays(7) }); // DPD 0-30 is empty: general 20%
  expect(res.status).toBe(403);
  expect((await res.json()).error).toContain("20%");
});

test("a disputed case or a do-not-call customer cannot be approved, but can be rejected", async () => {
  loan = { dpd: 45, escalatedAt: new Date(), customer: { doNotCall: false } };
  settlement = settle(1500);
  expect((await post({ decision: "APPROVED", validTill: inDays(7) })).status).toBe(409);
  loan = { dpd: 45, escalatedAt: null, customer: { doNotCall: true } };
  settlement = settle(1500);
  expect((await post({ decision: "APPROVED", validTill: inDays(7) })).status).toBe(409);
  expect(updates).toHaveLength(0);
  expect((await post({ decision: "REJECTED" })).status).toBe(200);
});
