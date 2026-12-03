"use client";

import { useEffect, useRef } from "react";
import { format, parse } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDay, formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { LmsScheduleRow } from "../types";
import { LmsStatusBadge } from "./lms-status-badge";

/**
 * @component LmsScheduleTable
 * @description The "EMIs" tab: every EMI as one dense ~32px row (# · due date · EMI · paid · status), fixed column widths so the status badge is never clipped. The principal / interest
 * split is in a tooltip on the amount, the paid date in one on the paid amount. The table fills its tab and scrolls inside it, with a sticky header; on load it scrolls to the first
 * unpaid EMI so the one that matters is in view.
 * @param schedule The EMIs, in order.
 */
export const LmsScheduleTable = ({ schedule, className }: { schedule: LmsScheduleRow[]; className?: string }) => {
  // The scrolling box and the first unpaid row, used to bring that row into view once.
  const boxRef = useRef<HTMLDivElement>(null);
  const firstUnpaidRef = useRef<HTMLTableRowElement>(null);
  const firstUnpaid = schedule.findIndex((r) => r.status !== "PAID");

  // Scroll only the table's own box (never the page): one row of context above the first unpaid EMI.
  useEffect(() => {
    const box = boxRef.current;
    const row = firstUnpaidRef.current;
    if (box && row) box.scrollTop = Math.max(row.offsetTop - 64, 0);
  }, [firstUnpaid]);

  if (schedule.length === 0) return <p className="text-sm text-muted-foreground">The LMS has not generated EMIs for this loan yet.</p>;

  return (
    <div ref={boxRef} className={cn("min-h-0 overflow-y-auto rounded-[14px] border border-border [&_[data-slot=table-container]]:overflow-visible", className)}>
      <Table className="table-fixed text-[13px] [&_td]:h-8 [&_td]:px-2 [&_td]:py-0 [&_th]:h-8 [&_th]:px-2">
        <colgroup>
          <col className="w-9" />
          <col />
          <col className="w-[23%]" />
          <col className="w-[21%]" />
          <col className="w-[5.75rem]" />
        </colgroup>
        <TableHeader className="sticky top-0 z-[1] bg-card">
          <TableRow>
            <TableHead className="text-xs">#</TableHead>
            <TableHead className="text-xs">Due date</TableHead>
            <TableHead className="text-right text-xs">EMI</TableHead>
            <TableHead className="text-right text-xs">Paid</TableHead>
            <TableHead className="text-xs">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {schedule.map((r, i) => (
            <TableRow key={r.installmentNo} ref={i === firstUnpaid ? firstUnpaidRef : undefined} className={cn(i === firstUnpaid && "bg-muted/60")}>
              <TableCell className="text-muted-foreground tabular-nums">{r.installmentNo}</TableCell>
              <TableCell className="whitespace-nowrap tabular-nums">{format(parse(r.dueDate, "yyyy-MM-dd", new Date()), "dd MMM yy")}</TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                <Tooltip>
                  <TooltipTrigger render={<span className="cursor-default underline decoration-border decoration-dotted underline-offset-4" />}>{formatInr(r.emi)}</TooltipTrigger>
                  <TooltipContent className="tabular-nums">
                    Principal {formatInr(r.principal)} + interest {formatInr(r.interest)}
                  </TooltipContent>
                </Tooltip>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {r.paidAmount > 0 ? (
                  r.paidOn ? (
                    <Tooltip>
                      <TooltipTrigger render={<span className="cursor-default" />}>{formatInr(r.paidAmount)}</TooltipTrigger>
                      <TooltipContent>Paid on {formatDay(r.paidOn)}</TooltipContent>
                    </Tooltip>
                  ) : (
                    formatInr(r.paidAmount)
                  )
                ) : (
                  <span className="text-muted-foreground">₹0</span>
                )}
              </TableCell>
              <TableCell>
                <LmsStatusBadge status={r.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};
