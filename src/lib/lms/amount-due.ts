import type { LmsLoanStatement } from "@/features/cases/types";

// One row of the "Total due" breakdown. `accruedOn` is set on bounce charges so the caller can say when each was applied.
export type AmountDueLine = { key: string; label: string; amount: number; kind: "emi" | "penalty" | "bounce" | "charge"; count?: number; accruedOn?: string[] };

// The same name check the plan uses for bounce / bouncing / cheque-bounce charges.
const BOUNCE = /bounce|bouncing/i;

// Everything the customer owes today, built only from LMS figures: overdue EMIs, penalty, then each unpaid fee (bounce charges first, other fees grouped by name).
// Charges with nothing due are dropped, so a zero bounce charge never shows.
export const buildAmountDue = (s: Pick<LmsLoanStatement, "dueNow" | "dueEmis" | "penalty" | "charges">): { total: number; lines: AmountDueLine[] } => {
  const lines: AmountDueLine[] = [];
  if (s.dueNow > 0) lines.push({ key: "emi", label: s.dueEmis > 1 ? `Overdue EMIs (${s.dueEmis})` : "Overdue EMI", amount: s.dueNow, kind: "emi", count: s.dueEmis });
  if (s.penalty > 0) lines.push({ key: "penalty", label: "Penalty", amount: s.penalty, kind: "penalty" });

  const grouped = new Map<string, AmountDueLine>();
  for (const c of s.charges) {
    if (c.due <= 0) continue;
    const bounce = BOUNCE.test(c.name);
    const key = bounce ? "bounce" : `charge:${c.name}`;
    const line = grouped.get(key) ?? { key, label: bounce ? "Bounce charges" : c.name, amount: 0, kind: bounce ? "bounce" : "charge", count: 0, accruedOn: [] };
    line.amount += c.due;
    line.count = (line.count ?? 0) + 1;
    if (c.accruedOn) line.accruedOn?.push(c.accruedOn);
    grouped.set(key, line);
  }
  const fees = [...grouped.values()].sort((a, b) => Number(b.kind === "bounce") - Number(a.kind === "bounce"));
  for (const f of fees) {
    f.accruedOn?.sort();
    if (f.kind === "bounce" && (f.count ?? 0) > 1) f.label = `Bounce charges (${f.count})`;
    else if (f.kind === "charge" && (f.count ?? 0) > 1) f.label = `${f.label} (${f.count})`;
    if (f.kind !== "bounce") delete f.accruedOn;
    lines.push(f);
  }
  return { total: lines.reduce((sum, l) => sum + l.amount, 0), lines };
};
