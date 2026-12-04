import type { ReactNode } from "react";
import { formatDay, formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { LmsLoanStatement } from "../types";

// One key / value cell of the grid. Callers only render it when there is a value, so no bare "-" appears.
const Term = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col border-b border-border pb-1.5">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="text-[13px] font-medium tabular-nums [overflow-wrap:anywhere]">{children}</dd>
  </div>
);

// Merges charges with the same name (e.g. six bounce charges) into one line with a count and summed amounts, so the list does not repeat itself.
const groupCharges = (charges: LmsLoanStatement["charges"]) => {
  const byName = new Map<string, { name: string; count: number; amount: number; due: number; accruedOn: string[] }>();
  for (const c of charges) {
    // A charge with nothing charged and nothing due (e.g. a zero bounce charge) is noise.
    if (c.amount === 0 && c.due === 0) continue;
    const row = byName.get(c.name) ?? { name: c.name, count: 0, amount: 0, due: 0, accruedOn: [] };
    row.count += 1;
    row.amount += c.amount;
    row.due += c.due;
    if (c.accruedOn) row.accruedOn.push(c.accruedOn);
    byName.set(c.name, row);
  }
  return [...byName.values()].map((r) => ({ ...r, accruedOn: r.accruedOn.sort() }));
};

/**
 * @component LmsLoanTerms
 * @description The "Loan" tab: the loan's LMS terms as a two-column key / value grid (amount, interest, tenure, dates, disbursal, UTR, repayment mode, LMS status). Empty fields are hidden.
 * @param statement The loan as the LMS reports it.
 */
export const LmsLoanTerms = ({ statement: s, className }: { statement: LmsLoanStatement; className?: string }) => {
  const status = [s.status, s.disbursementStatus].filter(Boolean).join(" · ");
  return (
    <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-2 p-2", className)}>
      {s.loanAmount > 0 && <Term label="Loan amount">{formatInr(s.loanAmount)}</Term>}
      {s.yearlyRoi > 0 && <Term label="Interest (yearly)">{s.yearlyRoi}%</Term>}
      {s.tenureMonths > 0 && <Term label="Tenure">{s.tenureMonths} months</Term>}
      {s.startDate && <Term label="Loan started">{formatDay(s.startDate)}</Term>}
      {s.emiStartDate && (
        <Term label="EMIs run">
          {formatDay(s.emiStartDate)} to {formatDay(s.emiEndDate)}
        </Term>
      )}
      {s.disbursedAmount !== null && (
        <Term label="Disbursed">
          {formatInr(s.disbursedAmount)}
          {s.disbursedOn && ` on ${formatDay(s.disbursedOn)}`}
        </Term>
      )}
      {s.utrNo && <Term label="Payment reference (UTR)">{s.utrNo}</Term>}
      {s.repaymentMode && <Term label="Repayment mode">{s.repaymentMode}</Term>}
      {status && <Term label="LMS status">{status}</Term>}
    </dl>
  );
};

/**
 * @component LmsCharges
 * @description The "Charges" tab: penalty, then every fee the LMS charged (same-name fees merged with a ×count), each with what is still due.
 * @param statement The loan as the LMS reports it.
 */
export const LmsCharges = ({ statement: s, className }: { statement: LmsLoanStatement; className?: string }) => {
  const charges = groupCharges(s.charges);
  if (s.penalty === 0 && charges.length === 0) return <p className="text-sm text-muted-foreground">No penalty or fees charged.</p>;
  return (
    <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-2 p-2", className)}>
      {s.penalty > 0 && <Term label="Penalty">{formatInr(s.penalty)}</Term>}
      {charges.map((c) => (
        <Term key={c.name} label={c.count > 1 ? `${c.name} (×${c.count})` : c.name}>
          {formatInr(c.amount)}
          {c.due > 0 && <span className="text-destructive"> · {formatInr(c.due)} due</span>}
          {c.accruedOn.length > 0 && <span className="block text-xs font-normal text-muted-foreground">Applied on {c.accruedOn.map((d) => formatDay(d)).join(", ")}</span>}
        </Term>
      ))}
    </dl>
  );
};
