import { beforeEach, expect, mock, test } from "bun:test";

// A fake settlements table: the job's updateMany is applied to these rows so the test checks what actually changes.
type Row = { id: string; status: string; validTill: Date | null };
let rows: Row[] = [];

mock.module("@/lib/prisma", () => ({
  prisma: {
    settlement: {
      updateMany: async ({ where, data }: { where: { status: string; validTill: { lt: Date } }; data: { status: string } }) => {
        const hit = rows.filter((r) => r.status === where.status && r.validTill !== null && r.validTill < where.validTill.lt);
        hit.forEach((r) => (r.status = data.status));
        return { count: hit.length };
      },
    },
  },
}));
const { expireSettlements } = await import("./settlements-job");

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);

beforeEach(() => {
  rows = [
    { id: "late", status: "APPROVED", validTill: day("2026-11-30") },
    { id: "today", status: "APPROVED", validTill: day("2026-12-01") },
    { id: "later", status: "APPROVED", validTill: day("2026-12-05") },
    { id: "legacy", status: "APPROVED", validTill: null },
    { id: "pending", status: "PENDING", validTill: null },
    { id: "done", status: "COMPLETED", validTill: day("2026-11-01") },
  ];
});

test("only approved offers past their deadline expire", async () => {
  expect(await expireSettlements("2026-12-01")).toEqual({ day: "2026-12-01", expired: 1 });
  expect(rows.map((r) => `${r.id}:${r.status}`)).toEqual(["late:EXPIRED", "today:APPROVED", "later:APPROVED", "legacy:APPROVED", "pending:PENDING", "done:COMPLETED"]);
});

test("a second run the same day changes nothing", async () => {
  await expireSettlements("2026-12-01");
  expect((await expireSettlements("2026-12-01")).expired).toBe(0);
});

test("the next day the deadline-today offer expires too", async () => {
  expect((await expireSettlements("2026-12-02")).expired).toBe(2);
});
