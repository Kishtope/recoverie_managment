import { beforeEach, expect, mock, test } from "bun:test";

// Fakes for the database and the LMS report calls, so the run lifecycle (guard, resume, polling, batches, activation) is tested without either.
let recentlyDone: unknown = null;
let running: unknown = null;
let resumable: unknown = null;
// The where clauses the guard and the resume lookup sent, so the tests can check the time windows they use.
let doneWhere: Record<string, unknown> | null = null;
let resumeWhere: Record<string, unknown> | null = null;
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
      // The recently-done check has `status: "DONE"`, the lock check `status: "RUNNING"`, the resume lookup `status: "FAILED"`.
      findFirst: async ({ where }: { where: { status?: string } }) => {
        if (where.status === "DONE") {
          doneWhere = where;
          return recentlyDone;
        }
        if (where.status === "RUNNING") return running;
        resumeWhere = where;
        return resumable;
      },
      // Run-lifecycle writes are guarded `where status: "RUNNING"`, so they arrive here; the fake treats the run as still RUNNING.
      updateMany: async (arg: { data: Record<string, unknown> }) => (updates.push(arg.data), { count: 1 }),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        running = { id: "run1", ...data };
        return running;
      },
      update: async ({ data }: { data: Record<string, unknown> }) => (updates.push(data), {}),
      delete: async () => ({}),
    },
    loan: { findMany: async () => [] },
    $transaction: async (arg: unknown) => {
      if (failTransactions) throw new Error("db down");
      // Interactive form: a batch save (loans/customers) or the final "mark DONE and make this report active" step.
      const tx = {
        loan: { findMany: async () => [], create: async () => ({ id: "l" }), update: async () => ({}) },
        customer: { create: async () => ({ id: "c" }), update: async () => ({}) },
        loanInstallment: { deleteMany: async () => ({}), createMany: async () => ({}) },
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
  recentlyDone = null;
  doneWhere = null;
  resumeWhere = null;
  running = null;
  resumable = null;
  polls = [];
  failTransactions = false;
  requested = 0;
  updates.length = 0;
  activated = false;
});

test("the scheduled trigger skips when a sync finished within the last hour, a manual refresh does not", async () => {
  recentlyDone = { id: "old" };
  await expect(startEmiDueSync("CRON")).rejects.toBeInstanceOf(SyncAlreadyDoneError);
  const run = await startEmiDueSync("user1");
  expect(run.triggeredBy).toBe("user1");
});

test("the scheduled trigger looks back one hour for a finished sync, not for the same calendar day", async () => {
  const before = Date.now();
  await startEmiDueSync("CRON");
  // A report-date match would block every slot after the first of the day; the guard must be a time window under the 2-hour schedule gap.
  expect(doneWhere).not.toHaveProperty("reportDate");
  const since = ((doneWhere!.finishedAt as { gte: Date }).gte).getTime();
  expect(before - since).toBeGreaterThanOrEqual(60 * 60_000 - 5_000);
  expect(before - since).toBeLessThanOrEqual(60 * 60_000 + 5_000);
});

test("a failed run only hands its report on for 30 minutes, so the next 2-hour slot asks for a fresh one", async () => {
  const before = Date.now();
  await startEmiDueSync("user1");
  const since = ((resumeWhere!.startedAt as { gte: Date }).gte).getTime();
  expect(before - since).toBeGreaterThanOrEqual(30 * 60_000 - 5_000);
  expect(before - since).toBeLessThanOrEqual(30 * 60_000 + 5_000);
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
