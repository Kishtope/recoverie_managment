import { addDays } from "@/lib/dates";

export type PtpState = "upcoming" | "kept" | "broken";

// Decides what became of one promise to pay. Kept = payments from the day it was made up to `ptpDate + graceDays` add up to at least the
// promised amount; broken = that window is over and they do not; upcoming = the window is still open. All days are "yyyy-MM-dd".
export const classifyPtp = ({
  ptpDate,
  ptpAmount,
  graceDays,
  today,
  paidInWindow,
}: {
  ptpDate: string;
  ptpAmount: number | null;
  graceDays: number;
  today: string;
  // Sum of the loan's payments from the day the promise was recorded to the end of the grace window.
  paidInWindow: number;
}): PtpState => {
  if (ptpAmount !== null && paidInWindow >= ptpAmount) return "kept";
  if (ptpAmount === null && paidInWindow > 0) return "kept"; // no amount promised: any payment counts
  return today > addDays(ptpDate, graceDays) ? "broken" : "upcoming";
};

// Decides what became of a promise made as several dated instalments. Each instalment is judged like a single promise, but against the
// running total: instalment N is kept when the payments from `madeOn` to its date + `graceDays` cover the amounts of instalments 1..N
// (so one early lump sum can cover a later instalment, and money paid for an earlier one is not counted twice).
// The whole promise is broken as soon as any instalment is broken, kept only when every instalment is kept, otherwise upcoming.
// A promise with one instalment (or an old row with none, passed as one) behaves exactly like classifyPtp. All days are "yyyy-MM-dd".
export const classifyPtpPlan = ({
  instalments,
  graceDays,
  today,
  madeOn,
  payments,
}: {
  instalments: { date: string; amount: number | null }[];
  graceDays: number;
  today: string;
  // The day the promise was recorded; earlier payments never count towards it.
  madeOn: string;
  payments: { day: string; amount: number }[];
}): PtpState => {
  const sorted = instalments.slice().sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length) return "upcoming";
  let cumulative = 0;
  let anyUpcoming = false;
  for (const item of sorted) {
    // A null amount ("any payment counts") only makes sense for a single promise; in a plan it adds nothing to the running total.
    cumulative += item.amount ?? 0;
    const windowEnd = addDays(item.date, graceDays);
    const paid = payments.filter((p) => p.day >= madeOn && p.day <= windowEnd).reduce((sum, p) => sum + p.amount, 0);
    const state = classifyPtp({ ptpDate: item.date, ptpAmount: item.amount === null ? null : cumulative, graceDays, today, paidInWindow: paid });
    if (state === "broken") return "broken";
    if (state === "upcoming") anyUpcoming = true;
  }
  return anyUpcoming ? "upcoming" : "kept";
};

// The instalments of one saved promise. Rows saved before instalments existed have none, so the Disposition's own date and amount stand in as one.
export const ptpInstalmentsOf = (d: {
  ptpDate: string | null;
  ptpAmount: number | null;
  instalments?: { date: string; amount: number }[];
}): { date: string; amount: number | null }[] => (d.instalments?.length ? d.instalments : d.ptpDate ? [{ date: d.ptpDate, amount: d.ptpAmount }] : []);

// How much a promise asks for by now: the instalments already due (passed in), or - for an old row with none - the single promised amount.
export const duePtpAmount = (d?: { ptpAmount: { toNumber: () => number } | null; ptpInstalments: { amount: { toNumber: () => number } }[] }): number =>
  !d ? 0 : d.ptpInstalments.length ? d.ptpInstalments.reduce((sum, i) => sum + i.amount.toNumber(), 0) : (d.ptpAmount?.toNumber() ?? 0);
