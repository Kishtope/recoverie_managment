"use client";

import type { ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";
import type { UseQueryResult } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { formatDay, formatInr } from "@/lib/format";
import { DPD_BUCKET_LABELS, dpdBucket } from "@/lib/dpd-bucket";
import { buildAmountDue } from "@/lib/lms/amount-due";
import { cn } from "@/lib/utils";
import type { LoanDetail, LmsStatementResponse } from "../types";

// One light tile: a muted label, the figure, and a one-line note. Figures use tabular numbers so amounts line up.
const Tile = ({ label, value, note, children, className }: { label: string; value: ReactNode; note?: ReactNode; children?: ReactNode; className?: string }) => (
  <div className={cn("flex min-w-0 flex-col justify-center gap-0.5 rounded-card border border-border bg-card px-3 py-2", className)}>
    <span className="text-xs text-muted-foreground">{label}</span>
    <div className="text-lg leading-tight font-bold tabular-nums">{value}</div>
    {children}
    {note && <span className="text-xs text-muted-foreground tabular-nums">{note}</span>}
  </div>
);

// Placeholder while the LMS answers (a div, so it may sit inside the figure slot).
const Waiting = ({ pending }: { pending: boolean }) => (pending ? <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Spinner />Loading…</span> : <span className="text-muted-foreground">Not in the LMS</span>);

/**
 * @component CaseBrief
 * @description The KPI strip: four tiles, the first one dominant. "Total due" (navy, largest) is everything owed today straight from the LMS (overdue EMIs + penalty + bounce and other
 * charges) with a breakdown popover, DPD and pending EMIs; before the LMS answers it shows our imported overdue amount. Then the oldest overdue EMI (falls back to the next EMI when
 * nothing is overdue) paid so far with a thin progress bar, and activity (calls placed, promises kept / broken).
 * @param loan The case from the detail route.
 * @param lms The LMS query owned by the case page; tiles 2-4 depend on it.
 */
export const CaseBrief = ({ loan, lms, className }: { loan: LoanDetail; lms: UseQueryResult<LmsStatementResponse>; className?: string }) => {
  const s = lms.data?.statement;
  // Oldest unpaid EMI that is already due; when none is, the next one coming up.
  const oldestOverdue = s?.schedule.find((r) => r.status === "OVERDUE" || r.status === "DUE_TODAY");
  const nextUpcoming = s?.schedule.find((r) => r.status === "UPCOMING");
  const focusEmi = oldestOverdue ?? nextUpcoming;
  const percentPaid = s && s.totalEmis > 0 ? Math.round((s.paidEmis / s.totalEmis) * 100) : 0;
  // Everything owed today, built only from LMS figures; null until the LMS answers.
  const due = s ? buildAmountDue(s) : null;
  const pendingNote = loan.pendingEmis !== null ? (s ? `${loan.pendingEmis} of ${s.totalEmis} EMIs pending` : `${loan.pendingEmis} EMIs pending`) : null;

  return (
    <section aria-label="Collection summary" className={cn("grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]", className)}>
      <div className="col-span-2 flex min-w-0 items-center justify-between gap-4 rounded-card bg-brand-navy px-4 py-2 text-white lg:col-span-1">
        <div className="flex min-w-0 flex-col">
          <span className="text-xs text-white/70">{due ? "Total due" : "Overdue amount"}</span>
          <span className="text-[28px] leading-tight font-bold tabular-nums">{formatInr(due ? due.total : loan.overdueAmount)}</span>
          {due && due.lines.length > 0 && (
            <Popover>
              <PopoverTrigger render={<Button variant="ghost" size="sm" className="-ml-2 h-6 w-fit px-2 text-xs text-white/80 hover:bg-white/10 hover:text-white" />}>
                See breakdown
                <ChevronDownIcon data-icon="inline-end" />
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80">
                <ul className="flex flex-col gap-1.5 text-sm">
                  {due.lines.map((l) => (
                    <li key={l.key} className="flex flex-col">
                      <span className="flex items-baseline justify-between gap-3">
                        <span>{l.label}</span>
                        <span className="font-semibold tabular-nums">{formatInr(l.amount)}</span>
                      </span>
                      {l.accruedOn && l.accruedOn.length > 0 && <span className="text-xs text-muted-foreground">Applied on {l.accruedOn.map((d) => formatDay(d)).join(", ")}</span>}
                    </li>
                  ))}
                  <li className="flex items-baseline justify-between gap-3 border-t border-border pt-1.5 font-bold">
                    <span>Total due</span>
                    <span className="tabular-nums">{formatInr(due.total)}</span>
                  </li>
                </ul>
              </PopoverContent>
            </Popover>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
          {loan.dpd !== null && (
            <span className="rounded-full bg-destructive px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
              {loan.dpd} DPD · {DPD_BUCKET_LABELS[dpdBucket(loan.dpd)]}
            </span>
          )}
          {pendingNote && <span className="text-xs text-white/80 tabular-nums">{pendingNote}</span>}
        </div>
      </div>

      <Tile
        label={oldestOverdue ? "Oldest overdue" : "Next EMI"}
        value={s ? (focusEmi ? formatInr(focusEmi.pendingAmount || focusEmi.emi) : "All paid") : <Waiting pending={lms.isPending} />}
        note={focusEmi ? `${oldestOverdue ? "since" : "due"} ${formatDay(focusEmi.dueDate)}${loan.emiAmount !== null ? ` · EMI ${formatInr(loan.emiAmount)}` : ""}` : loan.emiAmount !== null ? `EMI ${formatInr(loan.emiAmount)} a month` : undefined}
        className={cn(oldestOverdue && "[&>div]:text-destructive")}
      />

      <Tile label="Paid so far" value={s ? formatInr(s.totalReceived) : <Waiting pending={lms.isPending} />} note={s ? `${s.paidEmis}/${s.totalEmis} EMIs` : undefined}>
        {s && <Progress value={percentPaid} aria-label={`${s.paidEmis} of ${s.totalEmis} EMIs paid`} className="my-0.5" />}
      </Tile>

      <Tile
        label="Activity"
        value={`${loan.stats.callsMade} ${loan.stats.callsMade === 1 ? "call" : "calls"}`}
        note={`Promises: ${loan.stats.ptpKept} kept · ${loan.stats.ptpBroken} broken`}
        className={cn(loan.stats.ptpBroken > 0 && "[&>span:last-child]:text-destructive")}
      />
    </section>
  );
};
