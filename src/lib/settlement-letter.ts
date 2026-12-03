// Plain-text settlement and closure letters, built from what the case page already has so no extra request is needed. The wording is a
// first draft: legal and finance still have to confirm the terms (docs/settlement-module.md, risks).
import { format, parse } from "date-fns";
import { formatInr } from "@/lib/format";

export type LetterContext = { customerName: string; agreementNo: string; company: string | null; branch: string | null };

// The parts of a settlement a letter needs (a subset of SettlementItem, so the letter does not depend on the UI types).
export type LetterSettlement = { requestedAmount: number; waiverAmount: number; validTill: string | null; completedAt: string | null; recoveredAmount?: number | null };

// "Loan agreement AG-1 (Company, Branch)"; company and branch are optional now, so only the ones that exist are shown.
const agreementLine = (ctx: LetterContext) => {
  const where = [ctx.company, ctx.branch].filter(Boolean).join(", ");
  return `Loan agreement ${ctx.agreementNo}${where ? ` (${where})` : ""}`;
};

// "2026-12-08" -> "08 Dec 2026".
const longDay = (day: string) => format(parse(day, "yyyy-MM-dd", new Date()), "dd MMM yyyy");

// The offer letter: what the customer pays, by when, and what is waived. `today` is the Indian calendar day the letter is written.
export const settlementLetterText = (ctx: LetterContext, s: LetterSettlement, today: string) =>
  [
    `One-time settlement letter`,
    `Date: ${longDay(today)}`,
    ``,
    `Dear ${ctx.customerName},`,
    ``,
    agreementLine(ctx),
    ``,
    `We have agreed to settle your overdue amount on the following terms:`,
    `- Amount to pay: ${formatInr(s.requestedAmount)}, in one payment`,
    `- Amount waived: ${formatInr(s.waiverAmount)}`,
    s.validTill ? `- Pay by: ${longDay(s.validTill)}` : null,
    ``,
    `This offer is valid only for the amount and date above. If the full amount is not received by the date, the offer lapses and the full dues apply again.`,
    `The loan is closed as "settled" once the payment is received. This is different from a loan paid in full.`,
  ]
    .filter((line) => line !== null)
    .join("\n");

// The closure (no-dues) letter, for after the settlement was paid.
export const closureLetterText = (ctx: LetterContext, s: LetterSettlement, today: string) =>
  [
    `Settlement closure letter`,
    `Date: ${longDay(today)}`,
    ``,
    `Dear ${ctx.customerName},`,
    ``,
    agreementLine(ctx),
    ``,
    `We confirm that your one-time settlement has been completed${s.completedAt ? ` on ${longDay(s.completedAt)}` : ""}.`,
    `- Amount received: ${formatInr(s.recoveredAmount ?? s.requestedAmount)}`,
    `- Amount waived: ${formatInr(s.waiverAmount)}`,
    ``,
    `Nothing further is due under this settlement. The account is closed as "settled".`,
  ].join("\n");
