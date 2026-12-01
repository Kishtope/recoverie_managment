import Link from "next/link";
import type { DataTableColumn } from "@/components/data-table";
import { formatInr } from "@/lib/format";
import type { AgencyPerformanceItem } from "../types";
import { AgencyStatusBadge } from "./agencies-table";

// Columns of the Overview performance table: one row per agency with its people, cases, what is outstanding and what was collected in the period.
export const agencyPerformanceColumns: DataTableColumn<AgencyPerformanceItem>[] = [
  {
    key: "agency",
    header: "Agency",
    cell: (a) => (
      <Link href={`/agencies/${a.agencyId}`} className="block truncate font-medium hover:underline">
        {a.name}
      </Link>
    ),
  },
  { key: "status", header: "Status", cell: (a) => <AgencyStatusBadge status={a.status} /> },
  { key: "members", header: "Members", className: "text-right tabular-nums", cell: (a) => a.members.toLocaleString("en-IN") },
  { key: "cases", header: "Active cases", className: "text-right tabular-nums", cell: (a) => a.activeCases.toLocaleString("en-IN") },
  { key: "outstanding", header: "Outstanding", className: "text-right tabular-nums", cell: (a) => formatInr(a.outstanding) },
  { key: "collected", header: "Collected", className: "text-right tabular-nums", cell: (a) => formatInr(a.collected) },
];
