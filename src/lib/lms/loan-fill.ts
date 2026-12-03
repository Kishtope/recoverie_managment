import { toDbDate } from "@/lib/dates";
import { num, toDay } from "./map-loan";

// The loan columns an LMS loan answer can fill, as stored today (null = empty). Decimal columns arrive as Prisma Decimals, hence the loose type.
export type LoanFillTarget = {
  loanAmount: unknown;
  tenureMonths: number | null;
  roi: unknown;
  disbursedOn: Date | null;
  totalPaid: unknown;
};

// What to write: only columns that are empty today and for which the LMS sent a usable value.
export type LoanFill = Partial<{ loanAmount: number; tenureMonths: number; roi: number; disbursedOn: Date; totalPaid: number }>;

// Decides which empty loan columns to fill from the raw LMS loan JSON (GetLoanById / GetLoanAgreementNo return the same terms). Pure: no network or database.
// A value already stored is never replaced, and a missing, zero or "no date" (0001-01-01) answer from the LMS is ignored rather than written.
// Mapping: TotalAmount -> loanAmount, Duration -> tenureMonths, IndicativeROI -> roi, StartDate -> disbursedOn, TotalReceivedAmt -> totalPaid.
export const toLoanFill = (input: unknown, existing: LoanFillTarget): LoanFill => {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const fill: LoanFill = {};

  const loanAmount = num(raw.TotalAmount);
  if (existing.loanAmount == null && loanAmount > 0) fill.loanAmount = loanAmount;

  const tenure = num(raw.Duration);
  if (existing.tenureMonths == null && Number.isInteger(tenure) && tenure > 0) fill.tenureMonths = tenure;

  const roi = num(raw.IndicativeROI);
  if (existing.roi == null && roi > 0 && roi < 1000) fill.roi = Math.round(roi * 100) / 100;

  const start = toDay(raw.StartDate);
  if (existing.disbursedOn == null && start) fill.disbursedOn = toDbDate(start);

  const paid = num(raw.TotalReceivedAmt);
  if (existing.totalPaid == null && paid > 0) fill.totalPaid = paid;

  return fill;
};
