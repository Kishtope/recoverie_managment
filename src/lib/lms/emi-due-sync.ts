import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { addDays, toDbDate, todayIst } from "@/lib/dates";
import { chunk } from "@/lib/imports/shared";
import { getEmiDueReport, requestEmiDueReport, type EmiDueRow } from "./emi-report";
import { LmsError } from "./errors";

// Reads a positive number from the environment, falling back to the default when it is unset or not a positive number.
const envNumber = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

// Time between "is the report ready?" checks (LMS_POLL_INTERVAL_MS), the longest the whole sync waits for the LMS batch job (LMS_MAX_WAIT_MS)
// and rows written per database transaction (LMS_SYNC_BATCH_SIZE). Read per call so they can be tuned without a code change.
const pollGapMs = () => envNumber("LMS_POLL_INTERVAL_MS", 60_000);
const maxWaitMs = () => envNumber("LMS_MAX_WAIT_MS", 15 * 60_000);
const batchSize = () => Math.floor(envNumber("LMS_SYNC_BATCH_SIZE", 200));
// A RUNNING row older than this is treated as dead (crashed server) so it can never block syncs forever.
const STALE_LOCK_MS = 30 * 60_000;
// A report requested this recently by a run that died can be picked up again instead of asking the LMS for another one.
const RESUME_WINDOW_MS = 6 * 3600_000;
// Error texts of runs whose report is still worth reading again (the server stopped, or only some batches failed).
const STALE_ERROR = "Timed out (the server stopped before it finished)";
const BATCH_ERROR_SUFFIX = "batch(es) failed";

// Thrown when another sync is already running; the route turns it into HTTP 409.
export class SyncBusyError extends Error {
  constructor() {
    super("A sync is already running. Wait for it to finish.");
    this.name = "SyncBusyError";
  }
}

// Thrown for the daily (cron) trigger when today's report was already saved completely; the routes treat it as "nothing to do".
export class SyncAlreadyDoneError extends Error {
  constructor() {
    super("Today's report was already synced.");
    this.name = "SyncAlreadyDoneError";
  }
}

// Report values arrive as numbers or text ("13"); anything else becomes null rather than a guess.
const toNumber = (v: unknown) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

// Collapses the LMS's double spaces ("HARISH  NAGPURE" -> "HARISH NAGPURE").
const cleanName = (name: unknown) => String(name ?? "").replace(/\s+/g, " ").trim();

// "2026-06-15T00:00:00" -> Date at midnight UTC for a @db.Date column; null when empty or invalid.
const toDay = (iso: unknown) => {
  if (typeof iso !== "string" || iso.length < 10) return null;
  const d = toDbDate(iso.slice(0, 10));
  return Number.isNaN(d.getTime()) ? null : d;
};

// Days past due and the oldest unpaid installment, taken from the schedule: the earliest installment due before today that still has money pending.
export const overdueFromSchedule = (schedule: { installmentNo: number; dueDate: Date; pendingAmount: number }[], today: string) => {
  const todayMs = toDbDate(today).getTime();
  const late = schedule.filter((s) => s.pendingAmount > 0 && s.dueDate.getTime() < todayMs).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const oldest = late[0];
  return {
    dpd: oldest ? Math.round((todayMs - oldest.dueDate.getTime()) / 86_400_000) : 0,
    oldestOverdueEmiNo: oldest?.installmentNo ?? null,
    oldestOverdueOn: oldest?.dueDate ?? null,
  };
};

// Money that arrived between two syncs: for every installment present in both schedules whose paid amount went up, the rise is one payment
// (paid on the LMS's payment date, or today when it gives none). Installments new to the schedule have no earlier figure, so they are not guessed at. Pure.
export const paymentsBetweenSyncs = (
  before: { installmentNo: number; paidAmount: number }[],
  after: { installmentNo: number; paidAmount: number; paymentDate: Date | null }[],
  today: string,
) => {
  const was = new Map(before.map((b) => [b.installmentNo, b.paidAmount]));
  return after.flatMap((a) => {
    const old = was.get(a.installmentNo);
    if (old === undefined) return [];
    const amount = Math.round((a.paidAmount - old) * 100) / 100;
    return amount > 0 ? [{ installmentNo: a.installmentNo, amount, paidOn: a.paymentDate ?? toDbDate(today), totalPaid: a.paidAmount }] : [];
  });
};

// Which Cases tab a loan belongs in after a sync, from what the LMS now says: nothing overdue -> CLOSED (the Closed tab); still overdue -> ACTIVE
// (a loan that fell due again is reopened); some money arrived while a balance remains and no follow-up is set for a future day -> follow up tomorrow,
// so a part-paying customer moves from Today to the Follow-up tab. Pure.
export const caseStateAfterSync = (loan: { overdueAmount: number | null; nextFollowUpOn: Date | null }, paidSinceLastSync: boolean, today: string) => {
  const cleared = loan.overdueAmount !== null && loan.overdueAmount <= 0;
  const status = cleared ? ("CLOSED" as const) : ("ACTIVE" as const);
  const behind = !loan.nextFollowUpOn || loan.nextFollowUpOn.getTime() <= toDbDate(today).getTime();
  const nextFollowUpOn = !cleared && paidSinceLastSync && behind ? toDbDate(addDays(today, 1)) : undefined;
  return { status, nextFollowUpOn };
};

// A report row turned into what we store, or null when it has no usable ids (counted as failed).
export const parseRow = (row: EmiDueRow, today: string) => {
  const agreementNo = String(row?.AgreementNo ?? "").trim();
  const financeId = toNumber(row?.FinanceId);
  if (!agreementNo || financeId === null || !Number.isInteger(financeId)) return null;
  const installments = (row.RepaymentSchedules ?? []).flatMap((s) => {
    const dueDate = toDay(s.DueDate);
    const installmentNo = toNumber(s.InstallmentNo);
    if (!dueDate || installmentNo === null) return [];
    return [
      {
        installmentNo,
        dueDate,
        emiAmount: toNumber(s.EMIAmount) ?? 0,
        paymentStatus: String(s.PaymentStatus ?? ""),
        paidAmount: toNumber(s.PaidAmount) ?? 0,
        pendingAmount: toNumber(s.PendingAmount) ?? 0,
        paymentDate: toDay(s.PaymentDate),
      },
    ];
  });
  return {
    agreementNo,
    financeId,
    customerName: cleanName(row.CustomerName) || agreementNo,
    emiAmount: toNumber(row.EMIAmount),
    overdueAmount: toNumber(row.DueAmount),
    pendingEmis: toNumber(row.DueCount),
    penaltyCharges: toNumber(row.LPC),
    vasDue: toNumber(row.VASDue),
    installments,
    ...overdueFromSchedule(installments, today),
  };
};

// Saves one batch of report rows: updates loans we hold (by agreement no.), creates the rest with their customer, and rewrites each loan's schedule.
// Returns how many rows were created / updated / unusable.
export const saveBatch = async (rows: EmiDueRow[], today: string, syncedAt: Date) => {
  const parsed = rows.map((r) => parseRow(r, today));
  const good = parsed.filter((p): p is NonNullable<typeof p> => p !== null);
  const result = { created: 0, updated: 0, failed: parsed.length - good.length };
  if (!good.length) return result;

  await prisma.$transaction(
    async (tx) => {
      const existing = await tx.loan.findMany({ where: { agreementNo: { in: good.map((g) => g.agreementNo) } }, select: { id: true, agreementNo: true, customerId: true, rateCorrectedAt: true } });
      const byAgreement = new Map(existing.map((l) => [l.agreementNo, l]));
      const loanIds: string[] = [];
      const createdIds = new Map<string, string>();
      const scheduleRows: { loanId: string; installmentNo: number; dueDate: Date; emiAmount: number; paymentStatus: string; paidAmount: number; pendingAmount: number; paymentDate: Date | null }[] = [];

      for (const g of good) {
        const fields = {
          financeId: g.financeId,
          emiAmount: g.emiAmount,
          overdueAmount: g.overdueAmount,
          pendingEmis: g.pendingEmis,
          penaltyCharges: g.penaltyCharges,
          vasDue: g.vasDue,
          dpd: g.dpd,
          oldestOverdueEmiNo: g.oldestOverdueEmiNo,
          oldestOverdueOn: g.oldestOverdueOn,
          lastSyncedAt: syncedAt,
        };
        const known = byAgreement.get(g.agreementNo);
        let loanId: string;
        if (known) {
          await tx.customer.update({ where: { id: known.customerId }, data: { name: g.customerName } });
          // A loan whose rate an Admin corrected keeps that EMI amount; the report's own EMI figure is skipped.
          await tx.loan.update({ where: { id: known.id }, data: known.rateCorrectedAt ? { ...fields, emiAmount: undefined } : fields });
          loanId = known.id;
          result.updated += 1;
        } else {
          const customer = await tx.customer.create({ data: { name: g.customerName }, select: { id: true } });
          const loan = await tx.loan.create({ data: { agreementNo: g.agreementNo, customerId: customer.id, ...fields }, select: { id: true } });
          loanId = loan.id;
          createdIds.set(g.agreementNo, loan.id);
          result.created += 1;
        }
        loanIds.push(loanId);
        for (const s of g.installments) scheduleRows.push({ loanId, ...s });
      }

      // Yesterday's schedule is about to be replaced; what was paid on it since then becomes a Payment so collection covers the days between syncs.
      const oldSchedule = await tx.loanInstallment.findMany({ where: { loanId: { in: loanIds } }, select: { loanId: true, installmentNo: true, paidAmount: true } });
      const oldByLoan = Map.groupBy(oldSchedule, (r) => r.loanId);
      const newByLoan = Map.groupBy(scheduleRows, (r) => r.loanId);
      const syncPayments = loanIds.flatMap((loanId) =>
        paymentsBetweenSyncs((oldByLoan.get(loanId) ?? []).map((r) => ({ installmentNo: r.installmentNo, paidAmount: r.paidAmount.toNumber() })), newByLoan.get(loanId) ?? [], today).map((p) => ({
          loanId,
          amount: p.amount,
          paidOn: p.paidOn,
          source: "LMS_SYNC",
          dedupeKey: `lms|${loanId}|${p.installmentNo}|${p.totalPaid.toFixed(2)}`,
        })),
      );
      if (syncPayments.length) await tx.payment.createMany({ data: syncPayments, skipDuplicates: true });

      // Move each loan to the right Cases tab (Closed when cleared, Follow-up after a part payment).
      const paidLoans = new Set(syncPayments.map((p) => p.loanId));
      const followUps = new Map((await tx.loan.findMany({ where: { id: { in: loanIds } }, select: { id: true, nextFollowUpOn: true } })).map((l) => [l.id, l.nextFollowUpOn]));
      for (const g of good) {
        const id = byAgreement.get(g.agreementNo)?.id ?? createdIds.get(g.agreementNo);
        if (!id) continue;
        const next = caseStateAfterSync({ overdueAmount: g.overdueAmount, nextFollowUpOn: followUps.get(id) ?? null }, paidLoans.has(id), today);
        await tx.loan.update({ where: { id }, data: { status: next.status, ...(next.nextFollowUpOn ? { nextFollowUpOn: next.nextFollowUpOn } : {}) } });
      }

      await tx.loanInstallment.deleteMany({ where: { loanId: { in: loanIds } } });
      if (scheduleRows.length) await tx.loanInstallment.createMany({ data: scheduleRows });
    },
    { timeout: 120_000, maxWait: 30_000 },
  );
  return result;
};

// Waits `ms` between report checks.
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Asks the LMS for the day's report (or re-reads `resumeRequestId` after a restart) and polls until it is ready: only "Pending / Running" retries
// (every LMS_POLL_INTERVAL_MS, up to LMS_MAX_WAIT_MS); any other problem stops with its error. Progress is recorded on the run.
const fetchEmiDueRows = async (runId: string, date: string, resumeRequestId: number | null) => {
  let requestId = resumeRequestId;
  if (requestId === null) {
    requestId = await requestEmiDueReport(date);
    await prisma.emiSyncRun.update({ where: { id: runId }, data: { requestId } });
    console.log(`EMI due sync ${runId}: requested report ${requestId}`);
  }
  await prisma.emiSyncRun.update({ where: { id: runId }, data: { phase: "WAITING" } });
  const deadline = Date.now() + maxWaitMs();
  let resumed = resumeRequestId !== null;
  for (;;) {
    let report;
    try {
      report = await getEmiDueReport(requestId);
    } catch (error) {
      // The LMS no longer knows the id we resumed: ask for a fresh report once, then keep the normal rules.
      if (resumed && error instanceof LmsError && error.code === "NOT_FOUND") {
        resumed = false;
        requestId = await requestEmiDueReport(date);
        await prisma.emiSyncRun.update({ where: { id: runId }, data: { requestId } });
        console.log(`EMI due sync ${runId}: resumed report not found, requested ${requestId}`);
        continue;
      }
      throw error;
    }
    await prisma.emiSyncRun.update({ where: { id: runId }, data: { attempts: { increment: 1 } } });
    console.log(`EMI due sync ${runId}: report ${requestId} is ${report.state === "READY" ? "ready" : report.jobState}`);
    if (report.state === "READY") return report.rows;
    if (Date.now() + pollGapMs() > deadline) throw new LmsError("UNAVAILABLE", `The LMS report was still ${report.jobState} after ${maxWaitMs() / 60_000} minutes`);
    await sleep(pollGapMs());
  }
};

// Reserves the single "sync running" slot and returns the run row at once. Dead runs are closed first; if two callers race, the later one backs off.
// Throws SyncBusyError when a sync is already running, and SyncAlreadyDoneError when the daily (CRON) trigger fires after today's report was saved.
// A run that died after requesting today's report hands its request id to the new run (returned as `requestId`) so the report is not generated twice.
export const startEmiDueSync = async (triggeredBy: string) => {
  const reportDate = toDbDate(todayIst());
  if (triggeredBy === "CRON" && (await prisma.emiSyncRun.findFirst({ where: { status: "DONE", reportDate }, select: { id: true } }))) throw new SyncAlreadyDoneError();

  await prisma.emiSyncRun.updateMany({
    where: { status: "RUNNING", startedAt: { lt: new Date(Date.now() - STALE_LOCK_MS) } },
    data: { status: "FAILED", error: STALE_ERROR, finishedAt: new Date() },
  });
  if (await prisma.emiSyncRun.findFirst({ where: { status: "RUNNING" }, select: { id: true } })) throw new SyncBusyError();

  const resumable = await prisma.emiSyncRun.findFirst({
    where: {
      reportDate,
      requestId: { not: null },
      status: "FAILED",
      startedAt: { gte: new Date(Date.now() - RESUME_WINDOW_MS) },
      OR: [{ error: STALE_ERROR }, { error: { endsWith: BATCH_ERROR_SUFFIX } }],
    },
    orderBy: { startedAt: "desc" },
    select: { requestId: true },
  });
  const run = await prisma.emiSyncRun.create({ data: { triggeredBy, reportDate, requestId: resumable?.requestId ?? null } });
  const first = await prisma.emiSyncRun.findFirst({ where: { status: "RUNNING" }, orderBy: [{ startedAt: "asc" }, { id: "asc" }], select: { id: true } });
  if (first && first.id !== run.id) {
    await prisma.emiSyncRun.delete({ where: { id: run.id } });
    throw new SyncBusyError();
  }
  return run;
};

// Does the slow part for a run from startEmiDueSync: generate the report (or resume its stored request id), wait for it, save it in batches and record
// DONE or FAILED on the run. A batch that fails is counted and skipped so the others still save, but then the run ends FAILED and does not become the active
// report; saving is an upsert, so retrying is safe. Never throws: a failure is stored on the run and logged, so running it in the background cannot crash the server.
export const finishEmiDueSync = async (run: { id: string; triggeredBy: string; requestId?: number | null }, date: string = todayIst()) => {
  try {
    const rows = await fetchEmiDueRows(run.id, date, run.requestId ?? null);
    await prisma.emiSyncRun.update({ where: { id: run.id }, data: { total: rows.length, phase: "SAVING" } });
    const syncedAt = new Date();
    const totals = { created: 0, updated: 0, failed: 0, batches: 0, failedBatches: 0 };
    for (const part of chunk(rows, batchSize())) {
      totals.batches += 1;
      try {
        const r = await saveBatch(part, date, syncedAt);
        totals.created += r.created;
        totals.updated += r.updated;
        totals.failed += r.failed;
      } catch (error) {
        totals.failedBatches += 1;
        totals.failed += part.length;
        console.error(`EMI due sync ${run.id}: batch ${totals.batches} failed:`, error instanceof Error ? error.message : error);
      }
      await prisma.emiSyncRun.update({ where: { id: run.id }, data: totals });
    }
    if (totals.failedBatches > 0) {
      // Only a RUNNING run can fail: the stale-lock reaper may already have ended it.
      await prisma.emiSyncRun.updateMany({ where: { id: run.id, status: "RUNNING" }, data: { status: "FAILED", error: `${totals.failedBatches} of ${totals.batches} ${BATCH_ERROR_SUFFIX}`, finishedAt: new Date() } });
      return;
    }
    // Every batch saved: a loan that was in an earlier report but not in this one has nothing due any more, so it moves to the Closed tab.
    await prisma.loan.updateMany({ where: { status: "ACTIVE", lastSyncedAt: { not: null, lt: syncedAt } }, data: { status: "CLOSED" } });
    // The new report becomes the active one only now that every batch is saved.
    // Only a still-RUNNING run may become DONE; if the stale-lock reaper failed it meanwhile, the current active report is left alone.
    await prisma.$transaction(async (tx) => {
      const done = await tx.emiSyncRun.updateMany({ where: { id: run.id, status: "RUNNING" }, data: { status: "DONE", isActive: true, finishedAt: new Date() } });
      if (done.count === 1) await tx.emiSyncRun.updateMany({ where: { isActive: true, id: { not: run.id } }, data: { isActive: false } });
    });
    if (run.triggeredBy !== "CRON") await logAudit(run.triggeredBy, "cases.sync", "EmiSyncRun", run.id, { total: rows.length, ...totals });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    console.error("EMI due sync failed:", error);
    await prisma.emiSyncRun.updateMany({ where: { id: run.id, status: "RUNNING" }, data: { status: "FAILED", error: message.slice(0, 2000), finishedAt: new Date() } }).catch(() => {});
  }
};

// The most recent sync, for the Refresh button and the "last synced" line; null before the first one.
export const getLatestEmiSync = () => prisma.emiSyncRun.findFirst({ orderBy: { startedAt: "desc" } });
