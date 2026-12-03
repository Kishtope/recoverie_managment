import type { CurrentUser } from "@/lib/access";
import { fromDbDate, todayIst } from "@/lib/dates";
import { formatDay, formatInr } from "@/lib/format";
import { buildLoanListWhere } from "@/lib/loans-list-where";
import { fillTemplate, MESSAGE_PLACEHOLDERS } from "@/lib/message-template";
import { prisma } from "@/lib/prisma";
import { BROADCAST_FILTER_KEYS, MAX_BROADCAST_RECIPIENTS } from "@/features/broadcasts/schemas";

// A mobile number reduced to its last 10 digits (any formatting, optional +91 / 0), or null when that is not a 10-digit Indian mobile (starts 6-9).
export const normaliseMobile = (raw: string | null | undefined) => {
  const digits = (raw ?? "").replace(/\D/g, "").slice(-10);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
};

// Splits pasted text (one number per line, or separated by commas / spaces) into distinct valid numbers and the entries that are not valid numbers.
export const parseNumbers = (text: string) => {
  const valid = new Set<string>();
  const invalid: string[] = [];
  for (const entry of text.split(/[\s,;]+/).filter(Boolean)) {
    const mobile = normaliseMobile(entry);
    if (mobile) valid.add(mobile);
    else if (!invalid.includes(entry)) invalid.push(entry);
  }
  return { valid: [...valid], invalid };
};

// The loan fields a Broadcast reads; amounts come from the imported / synced figures (no per-loan LMS call, which would be far too slow for a big audience).
export type AudienceLoan = {
  id: string;
  agreementNo: string;
  overdueAmount: { toNumber: () => number } | null;
  oldestOverdueOn: Date | null;
  customer: { name: string; mobilePrimary: string | null; mobileAlt: string | null; doNotCall: boolean };
  dispositions: { ptpDate: Date | null }[];
};

// One person the message is for: the filled-in text, and either a number to send to (PENDING) or the reason it is skipped.
export type PlannedRecipient = { loanId: string | null; customerName: string | null; mobile: string; text: string; status: "PENDING" | "SKIPPED"; error: string | null };

// Placeholder keys the body actually uses, e.g. ["name", "amount"].
const usedPlaceholders = (body: string) => MESSAGE_PLACEHOLDERS.map((p) => p.key).filter((k) => body.includes(`{${k}}`));

// Turns the matching cases and the pasted numbers into recipients. Pure (no DB). A case is skipped when the customer asked not to be contacted, has no usable
// mobile, or lacks a value a placeholder in the text needs; a pasted number has no case, so a text with placeholders can't be filled for it and is skipped.
// The same number and text is only ever sent once.
export const planRecipients = (body: string, loans: AudienceLoan[], numbers: string[]): PlannedRecipient[] => {
  const out: PlannedRecipient[] = [];
  const seen = new Set<string>();
  const push = (r: PlannedRecipient) => {
    const key = `${r.mobile}|${r.text}`;
    if (r.status === "PENDING" && seen.has(key)) return;
    seen.add(key);
    out.push(r);
  };

  for (const l of loans) {
    const mobile = normaliseMobile(l.customer.mobilePrimary) ?? normaliseMobile(l.customer.mobileAlt);
    const amount = l.overdueAmount?.toNumber() ?? null;
    const ptp = fromDbDate(l.dispositions[0]?.ptpDate ?? null);
    const due = fromDbDate(l.oldestOverdueOn);
    const { text, missing } = fillTemplate(body, {
      name: l.customer.name,
      amount: amount !== null && amount > 0 ? formatInr(amount) : null,
      agreementNo: l.agreementNo,
      dueDate: due ? formatDay(due) : null,
      ptpDate: ptp ? formatDay(ptp) : null,
    });
    const base = { loanId: l.id, customerName: l.customer.name, text };
    if (l.customer.doNotCall) push({ ...base, mobile: mobile ?? "", status: "SKIPPED", error: "Customer asked not to be contacted" });
    else if (!mobile) push({ ...base, mobile: "", status: "SKIPPED", error: "No usable mobile number" });
    else if (missing.length) push({ ...base, mobile, status: "SKIPPED", error: `No value for ${missing.map((m) => `{${m}}`).join(", ")}` });
    else push({ ...base, mobile, status: "PENDING", error: null });
  }

  const needs = usedPlaceholders(body);
  for (const mobile of numbers) {
    if (needs.length) push({ loanId: null, customerName: null, mobile, text: body, status: "SKIPPED", error: `A pasted number has no case to fill ${needs.map((m) => `{${m}}`).join(", ")}` });
    else push({ loanId: null, customerName: null, mobile, text: body, status: "PENDING", error: null });
  }
  return out;
};

// Counts of a plan for the preview: how many can be sent, how many are skipped and why.
export const summarisePlan = (plan: PlannedRecipient[]) => {
  const skippedReasons: Record<string, number> = {};
  for (const r of plan) if (r.status === "SKIPPED" && r.error) skippedReasons[r.error] = (skippedReasons[r.error] ?? 0) + 1;
  return { sendable: plan.filter((r) => r.status === "PENDING").length, skipped: plan.filter((r) => r.status === "SKIPPED").length, skippedReasons };
};

// Loads the open cases matching the audience filters, limited to what `user` may see. Only the Cases filter keys are used; "all" and blanks are dropped.
// Returns one more than the cap so the caller can tell the audience is too big.
export const loadAudienceLoans = async (user: CurrentUser, filters: Record<string, string>): Promise<AudienceLoan[]> => {
  const sp = new URLSearchParams();
  for (const key of BROADCAST_FILTER_KEYS) {
    const v = filters[key]?.trim();
    if (v && v !== "all") sp.set(key, v);
  }
  return prisma.loan.findMany({
    where: { AND: [{ status: "ACTIVE" }, buildLoanListWhere(user, sp)] },
    select: {
      id: true,
      agreementNo: true,
      overdueAmount: true,
      oldestOverdueOn: true,
      customer: { select: { name: true, mobilePrimary: true, mobileAlt: true, doNotCall: true } },
      // Only an upcoming promise counts for {ptpDate}, as on the single-case send.
      dispositions: { where: { outcome: "PTP", ptpDate: { gte: new Date(`${todayIst()}T00:00:00.000Z`) } }, orderBy: { createdAt: "desc" }, take: 1, select: { ptpDate: true } },
    },
    orderBy: { id: "asc" },
    take: MAX_BROADCAST_RECIPIENTS + 1,
  });
};
