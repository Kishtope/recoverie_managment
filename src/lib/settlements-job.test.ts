import { beforeEach, expect, mock, test } from "bun:test";

// A fake settlements table: the job's queries are answered from these rows and its update is applied to them, so the test checks what really changes.
type Row = { id: string; loanId: string; status: string; validTill: Date | null };
let rows: Row[] = [];
const audits: string[] = [];

mock.module("@/lib/audit", () => ({
  SYSTEM_ACTOR: "system",
  logAudit: async (user: string, action: string, _entity: string, id?: string) => void audits.push(`${user}:${action}:${id}`),
}));
mock.module("@/lib/prisma", () => ({
  prisma: {
    settlement: {
      findMany: async ({ where }: { where: { status: string; validTill: { lt: Date } } }) =>
        rows.filter((r) => r.status === where.status && r.validTill !== null && r.validTill < where.validTill.lt).map((r) => ({ id: r.id, loanId: r.loanId })),
      updateMany: async ({ where, data }: { where: { id: { in: string[] }; status: string }; data: { status: string } }) => {
        const hit = rows.filter((r) => where.id.in.includes(r.id) && r.status === where.status);
        hit.forEach((r) => (r.status = data.status));
        return { count: hit.length };
      },
    },
  },
}));
const { expireSettlements } = await import("./settlements-job");

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);

beforeEach(() => {
  audits.length = 0;
  rows = [
    { id: "late", loanId: "L1", status: "APPROVED", validTill: day("2026-11-30") },
    { id: "today", loanId: "L2", status: "APPROVED", validTill: day("2026-12-01") },
    { id: "later", loanId: "L3", status: "APPROVED", validTill: day("2026-12-05") },
    { id: "legacy", loanId: "L4", status: "APPROVED", validTill: null },
    { id: "pending", loanId: "L5", status: "PENDING", validTill: null },
    { id: "done", loanId: "L6", status: "COMPLETED", validTill: day("2026-11-01") },
  ];
});

test("only approved offers past their deadline expire", async () => {
  expect(await expireSettlements("2026-12-01")).toEqual({ day: "2026-12-01", expired: 1 });
  expect(rows.map((r) => `${r.id}:${r.status}`)).toEqual(["late:EXPIRED", "today:APPROVED", "later:APPROVED", "legacy:APPROVED", "pending:PENDING", "done:COMPLETED"]);
});

test("each expiry is audited as the system actor", async () => {
  await expireSettlements("2026-12-02");
  expect(audits).toEqual(["system:settlement.expire:late", "system:settlement.expire:today"]);
});

test("a second run the same day changes and audits nothing more", async () => {
  await expireSettlements("2026-12-01");
  audits.length = 0;
  expect((await expireSettlements("2026-12-01")).expired).toBe(0);
  expect(audits).toEqual([]);
});

test("the next day the deadline-today offer expires too", async () => {
  expect((await expireSettlements("2026-12-02")).expired).toBe(2);
});
