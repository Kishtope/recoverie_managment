// Settlement rules: the customer pays `requested` and the rest of the overdue amount is waived.
import { addDays } from "@/lib/dates";
import { dpdBucket } from "@/lib/dpd-bucket";
import { LIMIT_BUCKETS, type SettlementDpdLimits } from "@/lib/settings-defaults";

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

// A payment as the settlement rules see it: the amount and the "yyyy-MM-dd" day it was paid.
export type SettlementPayment = { amount: number; paidOn: string };

// What the customer has paid towards an offer: payments from the approval day on, and (when the offer has a deadline) up to and including it.
// Anything earlier or later is not for this offer, so a wrong match can never complete it.
export const settlementPaid = (payments: SettlementPayment[], window: { approvedOn: string; validTill: string | null }) =>
  round2(payments.filter((p) => p.paidOn >= window.approvedOn && (window.validTill === null || p.paidOn <= window.validTill)).reduce((sum, p) => sum + p.amount, 0));

// How much of the agreed amount is still to come (never negative).
export const settlementShortBy = (requested: number, paid: number) => round2(Math.max(0, requested - paid));

// True when the payments cover the agreed amount; compared in whole paise so float drift (0.1 + 0.2) cannot block completion.
export const settlementCovered = (requested: number, paid: number) => Math.round(paid * 100) >= Math.round(requested * 100);

// The Manager's waiver limit for a case: the limit of its current DPD bucket when the Admin set one, otherwise the general limit.
// A case with no DPD, or a bucket left empty, uses the general limit.
export const managerLimitFor = (dpd: number | null | undefined, general: number, bucketLimits: Partial<SettlementDpdLimits> | null | undefined) => {
  const bucket = dpdBucket(dpd);
  const own = (LIMIT_BUCKETS as readonly string[]).includes(bucket) ? bucketLimits?.[bucket as (typeof LIMIT_BUCKETS)[number]] : null;
  return typeof own === "number" ? own : general;
};

// Why an offer cannot be approved right now even by someone within the limit: a disputed case or a do-not-call customer (compliance).
// Null when nothing stops it. Rejecting is never blocked, so the request can always be cleared.
export const approvalBlock = (escalatedAt: Date | string | null | undefined, doNotCall: boolean): string | null =>
  escalatedAt ? "This case is in dispute, so a settlement cannot be approved until a manager resolves it" : doNotCall ? "This customer is marked do-not-call, so a settlement cannot be approved" : null;

// The newest settlement of a case as the Cases list shows it (amounts as numbers, deadline as "yyyy-MM-dd").
export const summarizeSettlement = (s: { status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED" | "COMPLETED"; requestedAmount: { toNumber: () => number }; waiverAmount: { toNumber: () => number }; validTill: Date | null }) => {
  const waiver = s.waiverAmount.toNumber();
  const agreed = s.requestedAmount.toNumber();
  return { status: s.status, requestedAmount: agreed, waiverPct: waiverPct(waiver + agreed, waiver), validTill: s.validTill ? s.validTill.toISOString().slice(0, 10) : null };
};
