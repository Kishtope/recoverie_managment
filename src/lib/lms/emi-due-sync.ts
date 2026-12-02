import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { toDbDate, todayIst } from "@/lib/dates";
import { chunk } from "@/lib/imports/shared";
import { getEmiDueReport, requestEmiDueReport, type EmiDueRow } from "./emi-report";
import { LmsError } from "./errors";

// Time between "is the report ready?" checks, and the longest the whole sync waits for the LMS batch job.
const POLL_GAP_MS = 60_000;
const MAX_WAIT_MS = 15 * 60_000;
// A RUNNING row older than this is treated as dead (crashed server) so it can never block syncs forever.
const STALE_LOCK_MS = 30 * 60_000;
// Rows written per database transaction.
const BATCH_SIZE = 200;

// Thrown when another sync is already running; the route turns it into HTTP 409.
export class SyncBusyError extends Error {
  constructor() {
    super("A sync is already running. Wait for it to finish.");
    this.name = "SyncBusyError";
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
      const existing = await tx.loan.findMany({ where: { agreementNo: { in: good.map((g) => g.agreementNo) } }, select: { id: true, agreementNo: true, customerId: true } });
      const byAgreement = new Map(existing.map((l) => [l.agreementNo, l]));
      const loanIds: string[] = [];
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
          await tx.loan.update({ where: { id: known.id }, data: fields });
          loanId = known.id;
          result.updated += 1;
        } else {
          const customer = await tx.customer.create({ data: { name: g.customerName }, select: { id: true } });
          const loan = await tx.loan.create({ data: { agreementNo: g.agreementNo, customerId: customer.id, ...fields }, select: { id: true } });
          loanId = loan.id;
          result.created += 1;
        }
        loanIds.push(loanId);
        for (const s of g.installments) scheduleRows.push({ loanId, ...s });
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

// Asks the LMS for the day's report and polls until it is ready: only "Pending / Running" retries (every 60 s, up to 15 min); any other problem stops with its error.
const fetchEmiDueRows = async (runId: string, date: string) => {
  const requestId = await requestEmiDueReport(date);
  await prisma.emiSyncRun.update({ where: { id: runId }, data: { requestId } });
  const deadline = Date.now() + MAX_WAIT_MS;
  for (;;) {
    const report = await getEmiDueReport(requestId);
    if (report.state === "READY") return report.rows;
    if (Date.now() + POLL_GAP_MS > deadline) throw new LmsError("UNAVAILABLE", `The LMS report was still ${report.jobState} after ${MAX_WAIT_MS / 60_000} minutes`);
    await sleep(POLL_GAP_MS);
  }
};

// Reserves the single "sync running" slot and returns the run row at once. Dead runs are closed first; if two callers race, the later one backs off.
// Throws SyncBusyError when a sync is already running.
export const startEmiDueSync = async (triggeredBy: string) => {
  await prisma.emiSyncRun.updateMany({
    where: { status: "RUNNING", startedAt: { lt: new Date(Date.now() - STALE_LOCK_MS) } },
    data: { status: "FAILED", error: "Timed out (the server stopped before it finished)", finishedAt: new Date() },
  });
  if (await prisma.emiSyncRun.findFirst({ where: { status: "RUNNING" }, select: { id: true } })) throw new SyncBusyError();
  const run = await prisma.emiSyncRun.create({ data: { triggeredBy, reportDate: toDbDate(todayIst()) } });
  const first = await prisma.emiSyncRun.findFirst({ where: { status: "RUNNING" }, orderBy: [{ startedAt: "asc" }, { id: "asc" }], select: { id: true } });
  if (first && first.id !== run.id) {
    await prisma.emiSyncRun.delete({ where: { id: run.id } });
    throw new SyncBusyError();
  }
  return run;
};

// Does the slow part for a run from startEmiDueSync: generate the report, wait for it, save it in batches and record DONE or FAILED on the run.
// Never throws: a failure is stored on the run and logged, so running it in the background cannot crash the server.
export const finishEmiDueSync = async (run: { id: string; triggeredBy: string }, date: string = todayIst()) => {
  try {
    const rows = await fetchEmiDueRows(run.id, date);
    await prisma.emiSyncRun.update({ where: { id: run.id }, data: { total: rows.length } });
    const syncedAt = new Date();
    const totals = { created: 0, updated: 0, failed: 0 };
    for (const part of chunk(rows, BATCH_SIZE)) {
      const r = await saveBatch(part, date, syncedAt);
      totals.created += r.created;
      totals.updated += r.updated;
      totals.failed += r.failed;
    }
    await prisma.emiSyncRun.update({ where: { id: run.id }, data: { status: "DONE", ...totals, finishedAt: new Date() } });
    if (run.triggeredBy !== "CRON") await logAudit(run.triggeredBy, "cases.sync", "EmiSyncRun", run.id, { total: rows.length, ...totals });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    console.error("EMI due sync failed:", error);
    await prisma.emiSyncRun.update({ where: { id: run.id }, data: { status: "FAILED", error: message.slice(0, 2000), finishedAt: new Date() } }).catch(() => {});
  }
};

// The most recent sync, for the Refresh button and the "last synced" line; null before the first one.
export const getLatestEmiSync = () => prisma.emiSyncRun.findFirst({ orderBy: { startedAt: "desc" } });
