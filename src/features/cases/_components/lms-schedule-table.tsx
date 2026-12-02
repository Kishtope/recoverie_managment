import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { formatDay, formatInr } from "@/lib/format";
import type { LmsScheduleRow } from "../types";
import { LmsStatusBadge } from "./lms-status-badge";

// Columns: EMI number, due date, amounts split into principal and interest, what was paid and when, and the status pill.
const columns: DataTableColumn<LmsScheduleRow>[] = [
  { key: "no", header: "EMI", cell: (r) => <span className="tabular-nums text-muted-foreground">{r.installmentNo}</span>, className: "w-14" },
  { key: "due", header: "Due date", cell: (r) => formatDay(r.dueDate), className: "whitespace-nowrap" },
  { key: "emi", header: "Amount", cell: (r) => <span className="font-medium">{formatInr(r.emi)}</span>, className: "text-right tabular-nums" },
  { key: "principal", header: "Principal", cell: (r) => formatInr(r.principal), className: "text-right tabular-nums" },
  { key: "interest", header: "Interest", cell: (r) => formatInr(r.interest), className: "text-right tabular-nums" },
  { key: "paid", header: "Paid", cell: (r) => (r.paidAmount > 0 ? formatInr(r.paidAmount) : "-"), className: "text-right tabular-nums" },
  { key: "paidOn", header: "Paid on", cell: (r) => formatDay(r.paidOn), className: "whitespace-nowrap" },
  { key: "status", header: "Status", cell: (r) => <LmsStatusBadge status={r.status} /> },
];

/**
 * @component LmsScheduleTable
 * @description The LMS repayment schedule, one row per EMI with its status. Scrolls sideways inside its own box on narrow screens (DataTable); shows an empty note when the LMS has no EMIs yet.
 * @param schedule The EMIs, in order.
 */
export const LmsScheduleTable = ({ schedule, className }: { schedule: LmsScheduleRow[]; className?: string }) =>
  schedule.length === 0 ? (
    <Empty className="p-4">
      <EmptyHeader>
        <EmptyTitle>No schedule yet</EmptyTitle>
        <EmptyDescription>The LMS has not generated EMIs for this loan.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : (
    <DataTable className={className} columns={columns} rows={schedule} getRowKey={(r) => String(r.installmentNo)} showIndex={false} />
  );
