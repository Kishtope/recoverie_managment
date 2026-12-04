import Link from "next/link";
import { ClipboardCheckIcon, ExternalLinkIcon, MapPinIcon, MoreVerticalIcon, UserCheckIcon, XCircleIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import type { DataTableColumn } from "@/components/data-table";
import { formatDay, formatInr } from "@/lib/format";
import { getInitials } from "@/lib/get-initials";
import { FIELD_VISIT_OUTCOME_LABELS, FIELD_VISIT_SOURCE_LABELS, FIELD_VISIT_STATUS_LABELS, type FieldVisitItem } from "../types";

// What a row can do. `checkingInId` is the visit whose check-in is running (its button shows a spinner); `cancellingId` the same for cancel.
export type FieldVisitRowActions = {
  // True for the signed-in field agent: they check in and record; everyone else assigns and cancels.
  isField: boolean;
  today: string;
  onCheckIn: (v: FieldVisitItem) => void;
  onRecord: (v: FieldVisitItem) => void;
  onAssign: (v: FieldVisitItem) => void;
  onCancel: (v: FieldVisitItem) => void;
  checkingInId: string | null;
  cancellingId: string | null;
};

const isActive = (v: FieldVisitItem) => v.status === "OPEN" || v.status === "ASSIGNED" || v.status === "CHECKED_IN";

// Opens the customer's address in a map; built from the address, area and pin the case already holds.
const mapsUrl = (v: FieldVisitItem) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([v.address, v.area, v.pin].filter(Boolean).join(", "))}`;

// Status pill: an unfinished visit past its due day reads "Overdue"; a finished one shows its outcome.
export const FieldVisitStatusBadge = ({ visit, today }: { visit: FieldVisitItem; today: string }) => {
  if (visit.status === "COMPLETED" && visit.outcome) return <Badge variant="secondary">{FIELD_VISIT_OUTCOME_LABELS[visit.outcome]}</Badge>;
  if (isActive(visit) && visit.dueOn < today) return <Badge variant="destructive">Overdue</Badge>;
  return <Badge variant={visit.status === "CANCELLED" ? "outline" : "secondary"}>{FIELD_VISIT_STATUS_LABELS[visit.status]}</Badge>;
};

// Columns of the Field visits table. The first cell is the customer (links to the case); the address cell carries a map link so the agent can navigate; the last cell
// holds the row actions for the signed-in role.
export const getFieldVisitsColumns = (a: FieldVisitRowActions): DataTableColumn<FieldVisitItem>[] => [
  {
    key: "customer",
    header: "Customer",
    cell: (v) => (
      <div className="flex items-center gap-3">
        <Avatar>
          <AvatarFallback>{getInitials(v.customerName)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <Link href={`/cases/${v.loanId}`} className="block truncate font-medium hover:underline">
            {v.customerName}
          </Link>
          <div className="truncate text-xs text-muted-foreground">
            {v.agreementNo}
            {v.mobile ? ` · ${v.mobile}` : ""}
          </div>
        </div>
      </div>
    ),
  },
  {
    key: "address",
    header: "Where to go",
    cell: (v) => (
      <div className="min-w-48 max-w-72">
        <div className="line-clamp-2 text-sm">{v.address ?? "-"}</div>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>{[v.landmark, v.area, v.pin].filter(Boolean).join(" · ") || "No area on file"}</span>
          {(v.address || v.pin) && (
            <a href={mapsUrl(v)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-foreground underline-offset-2 hover:underline">
              Map <ExternalLinkIcon className="size-3" />
            </a>
          )}
        </div>
      </div>
    ),
  },
  {
    key: "due",
    header: "Visit by",
    cell: (v) => (
      <div>
        <div>{formatDay(v.dueOn)}</div>
        <div className="text-xs text-muted-foreground">{FIELD_VISIT_SOURCE_LABELS[v.source]}</div>
      </div>
    ),
  },
  {
    key: "dues",
    header: "Overdue",
    className: "text-right",
    cell: (v) => (
      <div>
        <div className="tabular-nums">{formatInr(v.overdueAmount)}</div>
        <div className="text-xs text-muted-foreground">{v.dpd !== null ? `${v.dpd} days late` : "-"}</div>
      </div>
    ),
  },
  // A field agent only ever sees their own visits, so the agent column is for the people who assign.
  ...(a.isField
    ? []
    : [
        {
          key: "agent",
          header: "Field agent",
          cell: (v: FieldVisitItem) => (v.fieldAgent ? v.fieldAgent.name : <span className="text-muted-foreground">Unassigned</span>),
        },
      ]),
  {
    key: "status",
    header: "Status",
    cell: (v) => (
      <div className="flex flex-col items-start gap-1">
        <FieldVisitStatusBadge visit={v} today={a.today} />
        {v.status === "COMPLETED" && v.collectedAmount !== null && (
          <span className="text-xs text-muted-foreground">
            {formatInr(v.collectedAmount)}
            {v.receiptNo ? ` · ${v.receiptNo}` : ""}
          </span>
        )}
        {v.status === "COMPLETED" && v.outcome === "PTP" && <span className="text-xs text-muted-foreground">{formatInr(v.ptpAmount)} on {formatDay(v.ptpDate)}</span>}
      </div>
    ),
  },
  {
    key: "actions",
    header: "",
    className: "text-right",
    cell: (v) => {
      if (!isActive(v)) return null;
      if (a.isField) {
        return (
          <div className="flex justify-end gap-2">
            {v.status === "ASSIGNED" && (
              <Button size="sm" variant="outline" disabled={a.checkingInId === v.id} onClick={() => a.onCheckIn(v)}>
                {a.checkingInId === v.id ? <Spinner data-icon="inline-start" /> : <MapPinIcon data-icon="inline-start" />}
                Check in
              </Button>
            )}
            <Button size="sm" variant={v.status === "CHECKED_IN" ? "default" : "outline"} onClick={() => a.onRecord(v)}>
              <ClipboardCheckIcon data-icon="inline-start" />
              Record visit
            </Button>
          </div>
        );
      }
      const pending = a.cancellingId === v.id;
      return (
        <div className="flex justify-end gap-2">
          {v.status === "OPEN" && (
            <Button size="sm" variant="outline" onClick={() => a.onAssign(v)}>
              <UserCheckIcon data-icon="inline-start" />
              Assign
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label={`Actions for ${v.customerName}`} />}>
              {pending ? <Spinner /> : <MoreVerticalIcon />}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem render={<Link href={`/cases/${v.loanId}`} />}>
                  <ExternalLinkIcon />
                  Open case
                </DropdownMenuItem>
                {v.status !== "CHECKED_IN" && (
                  <DropdownMenuItem onClick={() => a.onAssign(v)}>
                    <UserCheckIcon />
                    {v.fieldAgent ? "Reassign" : "Assign"}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" disabled={pending} onClick={() => a.onCancel(v)}>
                  <XCircleIcon />
                  Cancel visit
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
  },
];
