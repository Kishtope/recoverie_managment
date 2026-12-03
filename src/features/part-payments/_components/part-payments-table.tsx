import Link from "next/link";
import { EyeIcon, PhoneIcon, UserIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DataTableColumn } from "@/components/data-table";
import { formatDay, formatInr } from "@/lib/format";
import type { PartPaymentListItem } from "../types";
import { PartPaymentStateBadge } from "./part-payment-state-badge";

// Columns of the Part payment tab: who, the money (agreed / paid / pending), when the rest is due and how that stands, who holds the case, and a button to open it.
export const partPaymentColumns: DataTableColumn<PartPaymentListItem>[] = [
  {
    key: "customer",
    header: "Customer",
    cell: (p) => (
      <div className="flex min-w-0 flex-col gap-1">
        <Link href={`/cases/${p.loanId}`} className="flex items-center gap-1 truncate font-medium hover:underline">
          <UserIcon className="size-3.5 shrink-0 text-muted-foreground" />
          {p.customerName}
        </Link>
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs text-muted-foreground">{p.agreementNo}</span>
          {p.mobile && (
            <Badge variant="secondary">
              <PhoneIcon data-icon="inline-start" />
              {p.mobile}
            </Badge>
          )}
        </div>
      </div>
    ),
  },
  { key: "agreed", header: "Agreed", className: "text-right tabular-nums", cell: (p) => formatInr(p.agreedAmount) },
  { key: "paid", header: "Paid", className: "text-right tabular-nums", cell: (p) => formatInr(p.paid) },
  { key: "pending", header: "Pending", className: "text-right tabular-nums", cell: (p) => <span className="font-semibold">{formatInr(p.balance)}</span> },
  {
    key: "due",
    header: "Next payment",
    cell: (p) => (
      <div className="flex flex-col items-start gap-1">
        <span className="tabular-nums">{formatDay(p.nextPaymentOn)}</span>
        <PartPaymentStateBadge item={p} />
      </div>
    ),
  },
  { key: "dpd", header: "DPD", className: "tabular-nums", cell: (p) => p.dpd ?? "-" },
  { key: "agent", header: "Agent", cell: (p) => p.agent?.name ?? <span className="text-muted-foreground">Unassigned</span> },
  {
    key: "actions",
    header: "Action",
    className: "text-right",
    cell: (p) => (
      <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/cases/${p.loanId}`} />}>
        <EyeIcon data-icon="inline-start" />
        Open case
      </Button>
    ),
  },
];
