import { beforeEach, expect, mock, test } from "bun:test";
import { NextResponse } from "next/server";

// Fakes for the signed-in user and the database: two agents and three unassigned loans.
let role = "ADMIN";
let loanWhere: unknown;
const created: { loanId: string; agentId: string; agencyId?: string | null }[] = [];
// Agency fake: swapped per test to cover inactive / outside agreement / no members / cap / branches.
let agencyRow: Record<string, unknown> | null = null;
let agencyMembers: unknown[] = [];
const audits: string[] = [];

mock.module("@/lib/auth", () => ({
  requireUser: async (roles?: string[]) => (roles && !roles.includes(role) ? { error: NextResponse.json({ error: "no" }, { status: 403 }) } : { user: { id: "u1", role } }),
  loanScopeWhere: () => ({}),
  userScopeWhere: () => ({}),
}));
mock.module("@/lib/audit", () => ({ logAudit: async (_u: string, action: string) => void audits.push(action) }));
mock.module("@/lib/prisma", () => ({
  prisma: {
    agency: { findUnique: async () => agencyRow },
    user: {
      findMany: async () =>
        agencyRow
          ? agencyMembers
          : [
              { id: "a1", name: "Asha", agencyId: null, access: [], products: [], _count: { allocations: 0 } },
              { id: "a2", name: "Ravi", agencyId: null, access: [], products: [], _count: { allocations: 0 } },
            ],
    },
    loan: {
      findMany: async (args: { where?: unknown }) => (loanWhere = args.where) && [
        { id: "L1", dpd: 100, overdueAmount: { toNumber: () => 5000 }, company: "AF", branch: "Balaghat" },
        { id: "L2", dpd: 40, overdueAmount: { toNumber: () => 3000 }, company: "AF", branch: "Balaghat" },
        { id: "L3", dpd: 5, overdueAmount: null, company: "AF", branch: "Balaghat" },
      ],
      count: async () => 3,
    },
    allocation: { createMany: async ({ data }: { data: { loanId: string; agentId: string; agencyId?: string | null }[] }) => (created.push(...data), { count: data.length }) },
    notification: { createMany: async ({ data }: { data: unknown[] }) => ({ count: data.length }) },
  },
}));
const { POST } = await import("./route");

const post = async (body: unknown) => (await POST(new Request("http://x/api/allocation/auto", { method: "POST", body: JSON.stringify(body) }))) as Response;

beforeEach(() => {
  role = "ADMIN";
  created.length = 0;
  audits.length = 0;
  agencyRow = null;
  agencyMembers = [];
});

test("agents and agency owners cannot run the engine (403)", async () => {
  role = "AGENT";
  expect((await post({ rule: "EQUAL", agentIds: ["a1"] })).status).toBe(403);
});

test("a bad body is a 400", async () => {
  expect((await post({ rule: "RANDOM", agentIds: ["a1"] })).status).toBe(400);
  expect((await post({ rule: "EQUAL", agentIds: [] })).status).toBe(400);
});

test("a dry run returns the plan and saves nothing", async () => {
  const body = await (await post({ rule: "EQUAL", agentIds: ["a1", "a2"], dryRun: true })).json();
  expect(body).toMatchObject({ dryRun: true, totalUnassigned: 3, assigned: 3, unassigned: 0 });
  expect(body.people.reduce((n: number, p: { cases: number }) => n + p.cases, 0)).toBe(3);
  expect(created).toHaveLength(0);
  expect(audits).toHaveLength(0);
});

test("a real run saves one allocation per case and audits it", async () => {
  const body = await (await post({ rule: "EQUAL", agentIds: ["a1", "a2"] })).json();
  expect(body).toMatchObject({ dryRun: false, assigned: 3, unassigned: 0 });
  expect(created.map((c) => c.loanId).sort()).toEqual(["L1", "L2", "L3"]);
  expect(audits).toEqual(["allocation.auto"]);
});

test("productIds limits the loans queried and is validated", async () => {
  await post({ rule: "EQUAL", agentIds: ["a1"], productIds: ["pA", "pB"], dryRun: true });
  expect(JSON.stringify(loanWhere)).toContain('{"productId":{"in":["pA","pB"]}}');
  await post({ rule: "EQUAL", agentIds: ["a1"], dryRun: true });
  expect(JSON.stringify(loanWhere)).not.toContain("productId");
  expect((await post({ rule: "EQUAL", agentIds: ["a1"], productIds: [""] })).status).toBe(400);
  expect((await post({ rule: "EQUAL", agentIds: ["a1"], productIds: "pA" })).status).toBe(400);
});

// Agency path: a healthy agency with two members; each test changes one thing.
const healthyAgency = (over: Record<string, unknown> = {}) => ({
  id: "ag1", name: "Acme", status: "ACTIVE", agreementStart: null, agreementEnd: null, maxActiveCases: null, access: [], _count: { allocations: 0 }, ...over,
});
const members = [
  { id: "m1", name: "Mina", agencyId: "ag1", access: [], products: [], _count: { allocations: 0 } },
  { id: "m2", name: "Omar", agencyId: "ag1", access: [], products: [], _count: { allocations: 0 } },
];

test("agency mode: an inactive agency, an expired agreement and no members are each a 400", async () => {
  agencyMembers = members;
  agencyRow = healthyAgency({ status: "INACTIVE" });
  expect((await post({ rule: "EQUAL", agencyId: "ag1" })).status).toBe(400);
  agencyRow = healthyAgency({ agreementEnd: new Date("2020-01-01T00:00:00Z") });
  expect((await post({ rule: "EQUAL", agencyId: "ag1" })).status).toBe(400);
  agencyRow = healthyAgency();
  agencyMembers = [];
  expect((await post({ rule: "EQUAL", agencyId: "ag1" })).status).toBe(400);
});

test("agency mode: allocations carry the agencyId, the result names the agency and the audit has it", async () => {
  agencyRow = healthyAgency();
  agencyMembers = members;
  const body = await (await post({ rule: "EQUAL", agencyId: "ag1" })).json();
  expect(body).toMatchObject({ assigned: 3, agency: { id: "ag1", name: "Acme" } });
  expect(created.every((c) => c.agencyId === "ag1")).toBe(true);
  expect(new Set(created.map((c) => c.agentId))).toEqual(new Set(["m1", "m2"]));
  expect(audits).toEqual(["allocation.auto"]);
});

test("agency mode: the case limit caps what is assigned; a full agency is a 400", async () => {
  agencyMembers = members;
  agencyRow = healthyAgency({ maxActiveCases: 2 });
  const body = await (await post({ rule: "EQUAL", agencyId: "ag1" })).json();
  expect(body.assigned).toBe(2);
  expect(created).toHaveLength(2);
  agencyRow = healthyAgency({ maxActiveCases: 5, _count: { allocations: 5 } });
  expect((await post({ rule: "EQUAL", agencyId: "ag1" })).status).toBe(400);
});

test("agency mode: the agency's branches are added to the loan filter", async () => {
  agencyMembers = members;
  agencyRow = healthyAgency({ access: [{ company: "AF", branch: "Balaghat" }] });
  await post({ rule: "EQUAL", agencyId: "ag1", dryRun: true });
  expect(JSON.stringify(loanWhere)).toContain('{"OR":[{"company":"AF","branch":"Balaghat"}]}');
});
