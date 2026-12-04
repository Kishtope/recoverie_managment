import { beforeEach, expect, mock, test } from "bun:test";
import { NextResponse } from "next/server";

// Fakes: the new agent a2; L1 held by a1, L2 already held by a2, L3 closed. L4 is outside the caller's scope (not returned).
let role = "MANAGER";
let agentFound = true;
let pendingFor: string | null = null;
let agentProducts: { id: string }[] = [];
const moved: string[] = [];
// Agency fakes for the agency path.
let agencyRow: Record<string, unknown> | null = null;
let agencyMembers: unknown[] = [];
const movedTo: Record<string, string> = {};
const audits: { action: string; meta: unknown }[] = [];

mock.module("@/lib/auth", () => ({
  requireUser: async (roles?: string[]) => (roles && !roles.includes(role) ? { error: NextResponse.json({ error: "no" }, { status: 403 }) } : { user: { id: "m1", role } }),
  loanScopeWhere: () => ({}),
  userScopeWhere: () => ({}),
}));
mock.module("@/lib/audit", () => ({ logAudit: async (_u: string, action: string, _e: string, _id: unknown, meta: unknown) => void audits.push({ action, meta }) }));
mock.module("@/lib/reassign-case", () => ({ moveCase: async (_tx: unknown, a: { loanId: string; agent: { id: string } }) => void (moved.push(a.loanId), (movedTo[a.loanId] = a.agent.id)) }));
mock.module("@/lib/telephony/pending", () => ({ findPendingCall: async (_db: unknown, agentId: string) => (pendingFor === agentId ? { id: "c" } : null) }));
mock.module("@/lib/prisma", () => ({
  prisma: {
    agency: { findUnique: async () => agencyRow },
    user: { findMany: async () => agencyMembers, findFirst: async () => (agentFound ? { id: "a2", name: "Ravi", agencyId: null, products: agentProducts } : null) },
    loan: {
      findMany: async () => [
        { id: "L1", status: "ACTIVE", productId: "pA", company: "AF", branch: "Balaghat", dpd: 10, overdueAmount: null, allocations: [{ id: "x1", agentId: "a1", agencyId: null }] },
        { id: "L2", status: "ACTIVE", company: "AF", branch: "Balaghat", dpd: 10, overdueAmount: null, allocations: [{ id: "x2", agentId: "a2", agencyId: "ag1" }] },
        { id: "L3", status: "CLOSED", allocations: [] },
        { id: "L5", status: "ACTIVE", company: "AF", branch: "Balaghat", dpd: 10, overdueAmount: null, allocations: [] },
        { id: "L6", status: "ACTIVE", company: "MF", branch: "Seoni", dpd: 10, overdueAmount: null, allocations: [] },
      ],
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
  },
}));
const { POST } = await import("./route");

const post = async (body: unknown) => (await POST(new Request("http://x/api/loans/bulk-reassign", { method: "POST", body: JSON.stringify(body) }))) as Response;

beforeEach(() => {
  role = "MANAGER";
  agentFound = true;
  pendingFor = null;
  agentProducts = [];
  moved.length = 0;
  audits.length = 0;
  agencyRow = null;
  agencyMembers = [];
});

test("an agent cannot bulk reassign (403) and an empty selection is a 400", async () => {
  role = "AGENT";
  expect((await post({ loanIds: ["L1"], agentId: "a2" })).status).toBe(403);
  role = "MANAGER";
  expect((await post({ loanIds: [], agentId: "a2" })).status).toBe(400);
});

test("an agent outside the caller's team is a 400 and nothing moves", async () => {
  agentFound = false;
  expect((await post({ loanIds: ["L1"], agentId: "a2" })).status).toBe(400);
  expect(moved).toHaveLength(0);
});

test("cases that cannot move are skipped with a reason; the rest move and the batch is audited once", async () => {
  const body = await (await post({ loanIds: ["L1", "L2", "L3", "L4"], agentId: "a2" })).json();
  expect(body.moved).toBe(1);
  expect(moved).toEqual(["L1"]);
  expect(Object.fromEntries(body.skipped.map((s: { loanId: string; reason: string }) => [s.loanId, s.reason]))).toEqual({
    L2: "Already allocated to Ravi",
    L3: "Loan is closed",
    L4: "Case not found",
  });
  expect(audits).toEqual([expect.objectContaining({ action: "loan.bulk_reassign" })]);
});

test("a case whose agent still owes a call outcome is skipped", async () => {
  pendingFor = "a1";
  const body = await (await post({ loanIds: ["L1"], agentId: "a2" })).json();
  expect(body.moved).toBe(0);
  expect(body.skipped[0].reason).toContain("call outcome");
});

test("an agent limited to other products gets the case skipped with a reason", async () => {
  agentProducts = [{ id: "pB" }];
  const body = await (await post({ loanIds: ["L1"], agentId: "a2" })).json();
  expect(body.moved).toBe(0);
  expect(body.skipped).toEqual([{ loanId: "L1", reason: "Ravi is not given cases of this product" }]);
  agentProducts = [{ id: "pA" }];
  expect((await (await post({ loanIds: ["L1"], agentId: "a2" })).json()).moved).toBe(1);
});

const agency = (over: Record<string, unknown> = {}) => ({ id: "ag1", name: "Acme", status: "ACTIVE", agreementStart: null, agreementEnd: null, maxActiveCases: null, access: [], _count: { allocations: 0 }, ...over });
const members = [
  { id: "m1", name: "Mina", agencyId: "ag1", dpdBuckets: null, access: [], products: [], _count: { allocations: 0 } },
  { id: "m2", name: "Omar", agencyId: "ag1", dpdBuckets: null, access: [], products: [], _count: { allocations: 0 } },
];
const reasons = (body: { skipped: { loanId: string; reason: string }[] }) => Object.fromEntries(body.skipped.map((s) => [s.loanId, s.reason]));

test("an agency owner cannot use agency mode (403)", async () => {
  role = "AGENCY_OWNER";
  expect((await post({ loanIds: ["L1"], agencyId: "ag1" })).status).toBe(403);
});

test("agency mode: cases are spread across the members and the skip reasons are returned", async () => {
  agencyRow = agency();
  agencyMembers = members;
  const body = await (await post({ loanIds: ["L1", "L2", "L3", "L4", "L5"], agencyId: "ag1" })).json();
  expect(body.moved).toBe(2);
  expect(new Set(Object.values(movedTo))).toEqual(new Set(["m1", "m2"]));
  expect(reasons(body)).toEqual({ L2: "Already with Acme", L3: "Loan is closed", L4: "Case not found" });
  expect(audits).toEqual([expect.objectContaining({ action: "loan.bulk_reassign", meta: expect.objectContaining({ toAgency: "ag1", moved: 2 }) })]);
});

test("agency mode: outside the agency's branches and over the case limit are skipped", async () => {
  agencyMembers = members;
  agencyRow = agency({ access: [{ company: "AF", branch: "Balaghat" }], maxActiveCases: 1 });
  const body = await (await post({ loanIds: ["L1", "L5", "L6"], agencyId: "ag1" })).json();
  expect(body.moved).toBe(1);
  expect(reasons(body)).toMatchObject({ L6: "Outside Acme's branches", L5: "Agency case limit reached" });
});

test("agency mode: an inactive agency is a 400 and nothing moves", async () => {
  agencyRow = agency({ status: "INACTIVE" });
  agencyMembers = members;
  expect((await post({ loanIds: ["L1"], agencyId: "ag1" })).status).toBe(400);
  expect(moved).toHaveLength(0);
});
