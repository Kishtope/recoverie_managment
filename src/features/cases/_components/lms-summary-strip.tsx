import type { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import { formatDay, formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { LmsLoanStatement } from "../types";

// One cell of the strip: a plain label, the figure and a short note. `bad` colours the figure when money is owed.
const Figure = ({ label, value, note, bad }: { label: string; value: ReactNode; note?: ReactNode; bad?: boolean }) => (
  <div className="flex min-w-0 flex-col gap-1 bg-card p-4">
    <span className="text-sm text-muted-foreground">{label}</span>
    <span className={cn("display-number truncate text-2xl md:text-3xl", bad && "text-destructive")}>{value}</span>
    {note && <span className="truncate text-xs text-muted-foreground">{note}</span>}
  </div>
);

/**
 * @component LmsSummaryStrip
 * @description The four numbers a collector wants first from the LMS: what is due now, what has been paid, the next EMI and how far through the schedule the loan is.
 * Same one-panel-with-dividers look as the stat strip at the top of the case page.
 * @param statement The loan as the LMS reports it.
 */
export const LmsSummaryStrip = ({ statement: s, className }: { statement: LmsLoanStatement; className?: string }) => {
  // First EMI not yet paid: the one the customer owes next (or is already late on).
  const next = s.schedule.find((r) => r.status !== "PAID");
  const percentPaid = s.totalEmis > 0 ? Math.round((s.paidEmis / s.totalEmis) * 100) : 0;

  return (
    <section aria-label="LMS summary" className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border md:grid-cols-4", className)}>
      <Figure label="Due now" value={formatInr(s.dueNow)} bad={s.dueNow > 0} note={s.dueEmis ? `${s.dueEmis} ${s.dueEmis === 1 ? "EMI" : "EMIs"} due or late` : "Nothing due"} />
      <Figure label="Paid so far" value={formatInr(s.totalReceived)} note={`${s.paidEmis} of ${s.totalEmis} EMIs`} />
      <Figure label="Next EMI" value={next ? formatInr(next.pendingAmount || next.emi) : "-"} note={next ? `due ${formatDay(next.dueDate)}` : "All EMIs paid"} />
      <div className="flex min-w-0 flex-col justify-between gap-3 bg-card p-4">
        <span className="text-sm text-muted-foreground">EMIs paid</span>
        <Progress value={percentPaid} aria-label={`${s.paidEmis} of ${s.totalEmis} EMIs paid`} />
        <span className="text-xs text-muted-foreground">{percentPaid}% of the schedule</span>
      </div>
    </section>
  );
};
