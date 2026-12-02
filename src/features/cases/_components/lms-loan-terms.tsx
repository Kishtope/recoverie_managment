import type { ReactNode } from "react";
import { formatDay, formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { LmsLoanStatement } from "../types";

// One label / value pair; an empty value shows "-".
const Term = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-w-0 items-baseline justify-between gap-3 border-b border-border pb-2">
    <dt className="text-sm text-muted-foreground">{label}</dt>
    <dd className="text-right text-sm font-medium wrap-break-word">{children || <span className="font-normal text-muted-foreground">-</span>}</dd>
  </div>
);

/**
 * @component LmsLoanTerms
 * @description The loan's terms from the LMS as a two-column list: amount, tenure, EMI, interest, key dates, disbursement, status, penalty and any fees charged.
 * @param statement The loan as the LMS reports it.
 */
export const LmsLoanTerms = ({ statement: s, className }: { statement: LmsLoanStatement; className?: string }) => (
  <dl className={cn("grid gap-x-8 gap-y-3 sm:grid-cols-2", className)}>
    <Term label="Loan amount">{formatInr(s.loanAmount)}</Term>
    <Term label="Tenure">{s.tenureMonths ? `${s.tenureMonths} months` : null}</Term>
    <Term label="EMI">{formatInr(s.emi)}</Term>
    <Term label="Interest (yearly)">{s.yearlyRoi ? `${s.yearlyRoi}%` : null}</Term>
    <Term label="Loan started">{formatDay(s.startDate)}</Term>
    <Term label="EMIs run">{s.emiStartDate ? `${formatDay(s.emiStartDate)} to ${formatDay(s.emiEndDate)}` : null}</Term>
    <Term label="Disbursed">{s.disbursedAmount !== null ? `${formatInr(s.disbursedAmount)} on ${formatDay(s.disbursedOn)}` : null}</Term>
    <Term label="Payment reference (UTR)">{s.utrNo}</Term>
    <Term label="Repayment mode">{s.repaymentMode}</Term>
    <Term label="LMS status">{[s.status, s.disbursementStatus].filter(Boolean).join(" · ") || null}</Term>
    <Term label="Penalty charges">{formatInr(s.penalty)}</Term>
    {s.charges.map((c) => (
      <Term key={c.name} label={c.name}>
        {formatInr(c.amount)}
        {c.due > 0 ? ` (${formatInr(c.due)} due)` : ""}
      </Term>
    ))}
  </dl>
);
