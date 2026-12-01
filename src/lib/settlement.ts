// Settlement rules: the customer pays `requested` and the rest of the overdue amount is waived.
import { addDays } from "@/lib/dates";

const round2 = (n: number) => Math.round(n * 100) / 100;

// How much of the overdue amount is waived by a settlement for `requested`.
export const waiverFor = (overdue: number, requested: number) => round2(Math.max(0, overdue - requested));

// The waiver as a percentage of the overdue amount (0 when nothing is overdue).
export const waiverPct = (overdue: number, waiver: number) => (overdue > 0 ? round2((waiver / overdue) * 100) : 0);

// Who may decide: an Admin always; a Manager only when the waiver is within the Admin's limit (project.md "ek limit tak settlement approve").
export const canDecideSettlement = (role: string, pct: number, managerLimitPct: number) => role === "ADMIN" || (role === "MANAGER" && pct <= managerLimitPct);

// The pre-filled "valid till" day for an offer approved today: today plus the Admin's default validity.
export const defaultValidTill = (today: string, validityDays: number) => addDays(today, validityDays);

// Checks the deadline an approver picked: a real "yyyy-MM-dd" day, not in the past and not more than `maxDays` ahead.
export const validTillError = (validTill: string | null | undefined, today: string, maxDays: number): string | null => {
  if (!validTill || !/^\d{4}-\d{2}-\d{2}$/.test(validTill) || Number.isNaN(Date.parse(validTill))) return "Pick the last day the customer can pay";
  if (validTill < today) return "The deadline cannot be in the past";
  if (validTill > addDays(today, maxDays)) return `The deadline can be at most ${maxDays} days from today`;
  return null;
};

// An approved offer lapses the day after its deadline; offers without a deadline (approved before deadlines existed) never lapse.
export const isOfferExpired = (validTill: string | null, today: string) => validTill !== null && today > validTill;

// Whole days from today to the deadline (0 on the last day, negative once passed); null when there is no deadline.
export const daysLeft = (validTill: string | null, today: string) =>
  validTill === null ? null : Math.round((Date.parse(validTill) - Date.parse(today)) / 86_400_000);

// Checks a settlement offer against the loan: it must be positive and below the overdue amount, otherwise there is nothing to waive.
export const settlementOfferError = (overdue: number | null, requested: number): string | null => {
  if (overdue === null || overdue <= 0) return "This loan has nothing overdue to settle";
  if (!(requested > 0)) return "Enter the amount the customer will pay";
  if (requested >= overdue) return "The offer must be less than the overdue amount, otherwise nothing is waived";
  return null;
};
