import { beforeEach, expect, mock, test } from "bun:test";

// Fakes for the database and the LMS report calls, so the run lifecycle (guard, resume, polling, batches, activation) is tested without either.
let doneToday: unknown = null;
let running: unknown = null;
let resumable: unknown = null;
let polls: ("PENDING" | "READY")[] = [];
let failTransactions = false;
let requested = 0;
const updates: Record<string, unknown>[] = [];
let activated = false;

const row = (n: number) => ({ FinanceId: n, AgreementNo: `A${n}`, CustomerName: "X", DueCount: 1, DueAmount: 10, LPC: 0, VASDue: 0, EMIAmount: 5, RepaymentSchedules: [] });

mock.module("@/lib/audit", () => ({ logAudit: async () => {} }));
mock.module("./emi-report", () => ({
  requestEmiDueReport: async () => ((requested += 1), 900 + requested),
  getEmiDueReport: async () => {
    const next = polls.shift() ?? "READY";
    return next === "PENDING" ? { state: "PENDING", jobState: "Pending" } : { state: "READY", rows: [row(1), row(2), row(3)] };
  },
}));
mock.module("@/lib/prisma", () => ({
  prisma: {
    emiSyncRun: {
      // The DONE-today check has `status: "DONE"`, the lock check `status: "RUNNING"`, the resume lookup `status: "FAILED"`.
      findFirst: async ({ where }: { where: { status?: string } }) => (where.status === "DONE" ? doneToday : where.status === "RUNNING" ? running : resumable),
      // Run-lifecycle writes are guarded `where status: "RUNNING"`, so they arrive here; the fake treats the run as still RUNNING.
      updateMany: async (arg: { data: Record<string, unknown> }) => (updates.push(arg.data), { count: 1 }),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        running = { id: "run1", ...data };
        return running;
      },
      update: async ({ data }: { data: Record<string, unknown> }) => (updates.push(data), {}),
      delete: async () => ({}),
    },
    loan: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    $transaction: async (arg: unknown) => {
      if (failTransactions) throw new Error("db down");
      // Interactive form: a batch save (loans/customers) or the final "mark DONE and make this report active" step.
      const tx = {
        loan: { findMany: async () => [], create: async () => ({ id: "l" }), update: async () => ({}) },
        customer: { create: async () => ({ id: "c" }), update: async () => ({}) },
        loanInstallment: { findMany: async () => [], deleteMany: async () => ({}), createMany: async () => ({}) },
        payment: { createMany: async () => ({}) },
        emiSyncRun: { updateMany: async (a: { data: Record<string, unknown> }) => ((activated ||= a.data.status === "DONE"), { count: 1 }) },
      };
      return (arg as (t: typeof tx) => Promise<unknown>)(tx);
    },
  },
}));

process.env.LMS_POLL_INTERVAL_MS = "1";
process.env.LMS_SYNC_BATCH_SIZE = "2";
const { finishEmiDueSync, startEmiDueSync, SyncAlreadyDoneError, SyncBusyError } = await import("./emi-due-sync");

beforeEach(() => {
  doneToday = null;
  running = null;
  resumable = null;
  polls = [];
  failTransactions = false;
  requested = 0;
  updates.length = 0;
  activated = false;
});

test("the daily trigger skips when today's report is already saved, a manual refresh does not", async () => {
  doneToday = { id: "old" };
  await expect(startEmiDueSync("CRON")).rejects.toBeInstanceOf(SyncAlreadyDoneError);
  const run = await startEmiDueSync("user1");
  expect(run.triggeredBy).toBe("user1");
});

test("a second sync while one is running is refused", async () => {
  running = { id: "other" };
  await expect(startEmiDueSync("user1")).rejects.toBeInstanceOf(SyncBusyError);
});

test("a run that died after requesting today's report hands its request id on", async () => {
  resumable = { requestId: 555 };
  const run = await startEmiDueSync("user1");
  expect(run.requestId).toBe(555);
});

test("waits through pending checks, saves in batches and makes the report active", async () => {
  polls = ["PENDING", "PENDING", "READY"];
  await finishEmiDueSync({ id: "run1", triggeredBy: "CRON" }, "2026-12-02");
  expect(requested).toBe(1);
  const last = updates.at(-1)!;
  expect(updates.some((u) => u.phase === "SAVING")).toBe(true);
  expect(updates.filter((u) => "attempts" in u).length).toBe(3);
  expect(updates.find((u) => u.batches === 2)).toBeTruthy(); // 3 rows, batch size 2
  expect(last.failedBatches ?? 0).toBe(0);
  expect(activated).toBe(true);
});

test("a resumed run reads the stored request id instead of asking for a new report", async () => {
  await finishEmiDueSync({ id: "run1", triggeredBy: "CRON", requestId: 777 }, "2026-12-02");
  expect(requested).toBe(0);
});

test("a failed batch marks the run FAILED and does not activate it", async () => {
  failTransactions = true;
  await finishEmiDueSync({ id: "run1", triggeredBy: "CRON" }, "2026-12-02");
  const last = updates.at(-1)!;
  expect(last.status).toBe("FAILED");
  expect(String(last.error)).toContain("batch(es) failed");
  expect(activated).toBe(false);
});
