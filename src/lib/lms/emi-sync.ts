import { prisma } from "@/lib/prisma";
import { chunk, sequential } from "@/lib/imports/shared";
import type { EmiDueRow } from "./emi-report";

// The loan figures the report refreshes, as numbers (null = not set).
export type DueFigures = { overdueAmount: number | null; pendingEmis: number | null; penaltyCharges: number | null; emiAmount: number | null };

// A loan we hold, as the planner sees it.
// `rateCorrected` is true once an Admin corrected the loan's rate: the report then no longer overwrites its EMI amount.
export type KnownLoan = { id: string; status: string; rateCorrected?: boolean } & DueFigures;

// One loan whose figures the report would change; `patch` holds only the fields that differ.
export type PlannedChange = { id: string; agreementNo: string; patch: Partial<DueFigures> };

export type SyncPlan = {
  changes: PlannedChange[];
  unchanged: number;
  // In the report but not in this app (the report covers every LMS loan; the sync never creates loans).
  notInApp: number;
  // In the app but CLOSED: a closed loan is left alone.
  closed: number;
  // Rows whose figures were not numbers.
  invalid: number;
};

// Report values arrive as numbers or text ("13"); anything else is rejected rather than guessed.
const toNumber = (v: unknown) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

// Maps one report row onto our loan fields: DueAmount -> overdue amount, DueCount -> pending EMIs, LPC -> penalty charges, EMIAmount -> EMI.
// (VASDue has no matching column and is not stored.)
const figuresOf = (row: EmiDueRow): DueFigures | null => {
  const f = { overdueAmount: toNumber(row.DueAmount), pendingEmis: toNumber(row.DueCount), penaltyCharges: toNumber(row.LPC), emiAmount: toNumber(row.EMIAmount) };
  return Object.values(f).some((v) => v === null) || !Number.isInteger(f.pendingEmis) ? null : f;
};

// Decides, without touching the database, what the report would change. A repeated agreement no. in the report keeps its last row.
export const planEmiSync = (rows: EmiDueRow[], known: Map<string, KnownLoan>): SyncPlan => {
  const plan: SyncPlan = { changes: [], unchanged: 0, notInApp: 0, closed: 0, invalid: 0 };
  const last = new Map<string, EmiDueRow>();
  for (const row of rows) if (row?.AgreementNo) last.set(String(row.AgreementNo).trim(), row);

  for (const [agreementNo, row] of last) {
    const loan = known.get(agreementNo);
    if (!loan) {
      plan.notInApp += 1;
      continue;
    }
    if (loan.status === "CLOSED") {
      plan.closed += 1;
      continue;
    }
    const next = figuresOf(row);
    if (!next) {
      plan.invalid += 1;
      continue;
    }
    const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => !(k === "emiAmount" && loan.rateCorrected) && v !== loan[k as keyof DueFigures])) as Partial<DueFigures>;
    if (Object.keys(patch).length) plan.changes.push({ id: loan.id, agreementNo, patch });
    else plan.unchanged += 1;
  }
  return plan;
};

// Looks up our loans for the agreement numbers in the report (in pieces, so the query stays small).
export const loadKnownLoans = async (agreementNos: string[]) => {
  const known = new Map<string, KnownLoan>();
  for (const part of chunk(agreementNos, 1000)) {
    const loans = await prisma.loan.findMany({
      where: { agreementNo: { in: part } },
      select: { id: true, agreementNo: true, status: true, overdueAmount: true, pendingEmis: true, penaltyCharges: true, emiAmount: true, rateCorrectedAt: true },
    });
    for (const l of loans) {
      known.set(l.agreementNo, {
        id: l.id,
        status: l.status,
        rateCorrected: l.rateCorrectedAt !== null,
        overdueAmount: l.overdueAmount?.toNumber() ?? null,
        pendingEmis: l.pendingEmis,
        penaltyCharges: l.penaltyCharges?.toNumber() ?? null,
        emiAmount: l.emiAmount?.toNumber() ?? null,
      });
    }
  }
  return known;
};

// Writes the planned changes, 500 loans per transaction so a failure never leaves a half-written batch.
export const applyEmiSync = async (changes: PlannedChange[]) => {
  for (const part of chunk(changes, 500)) {
    await prisma.$transaction((tx) => sequential(part, (c) => tx.loan.update({ where: { id: c.id }, data: c.patch })), { timeout: 60_000 });
  }
};

// Reads the report rows, plans against our loans and (only when `apply` is true) writes the changes. Returns the plan so a dry run shows what would change.
export const syncEmiDue = async (rows: EmiDueRow[], apply: boolean) => {
  const agreementNos = rows.map((r) => String(r?.AgreementNo ?? "").trim()).filter(Boolean);
  const plan = planEmiSync(rows, await loadKnownLoans(agreementNos));
  if (apply) await applyEmiSync(plan.changes);
  return plan;
};
