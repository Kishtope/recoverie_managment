import Link from "next/link";
import { EyeIcon, MoreVerticalIcon, PencilIcon, PowerIcon, PowerOffIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import type { DataTableColumn } from "@/components/data-table";
import { getInitials } from "@/lib/get-initials";
import { AGENCY_STATUS_LABELS, type AgencyItem } from "../types";
import { AgreementEnd } from "./agreement-end";

// What a row can do. `pendingId` is the agency a status change is running for (its button shows a spinner).
export type AgencyRowActions = {
  onEdit: (a: AgencyItem) => void;
  onActivate: (a: AgencyItem) => void;
  onDeactivate: (a: AgencyItem) => void;
  pendingId: string | null;
};

// Status pill shared by the list and the detail page: Active is filled, Inactive is outlined.
export const AgencyStatusBadge = ({ status }: { status: AgencyItem["status"] }) => (
  <Badge variant={status === "ACTIVE" ? "secondary" : "outline"}>{AGENCY_STATUS_LABELS[status]}</Badge>
);

// Columns of the Agencies table. The agency cell links to its page and shows the city on a muted line; row actions live in a 3-dots menu:
// View, Edit and Activate / Deactivate (deactivating asks first, in the view).
export const getAgenciesColumns = (actions: AgencyRowActions): DataTableColumn<AgencyItem>[] => [
  {
    key: "agency",
    header: "Agency",
    cell: (a) => (
      <div className="flex items-center gap-3">
        <Avatar>
          <AvatarFallback>{getInitials(a.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <Link href={`/agencies/${a.id}`} className="block truncate font-medium hover:underline">
            {a.name}
          </Link>
          <div className="truncate text-xs text-muted-foreground">{[a.city, a.state].filter(Boolean).join(", ") || "-"}</div>
        </div>
      </div>
    ),
  },
  {
    key: "contact",
    header: "Owner and contact",
    cell: (a) => (
      <div className="min-w-0">
        <div className="truncate">{a.owner?.name ?? <span className="text-muted-foreground">No owner yet</span>}</div>
        <div className="truncate text-xs text-muted-foreground">{[a.contactPerson, a.mobile].filter(Boolean).join(" · ") || "-"}</div>
      </div>
    ),
  },
  { key: "members", header: "Members", className: "text-right tabular-nums", cell: (a) => a.memberCount.toLocaleString("en-IN") },
  {
    key: "cases",
    header: "Active cases",
    className: "text-right tabular-nums",
    cell: (a) => (
      <>
        {a.activeCases.toLocaleString("en-IN")}
        {a.maxActiveCases !== null && <span className="text-muted-foreground"> / {a.maxActiveCases.toLocaleString("en-IN")}</span>}
      </>
    ),
  },
  { key: "commission", header: "Commission", className: "text-right tabular-nums", cell: (a) => (a.commissionPct === null ? "-" : `${a.commissionPct}%`) },
  { key: "agreement", header: "Agreement ends", cell: (a) => <AgreementEnd end={a.agreementEnd} /> },
  { key: "status", header: "Status", cell: (a) => <AgencyStatusBadge status={a.status} /> },
  {
    key: "actions",
    header: "",
    className: "text-right",
    cell: (a) => {
      const pending = actions.pendingId === a.id;
      return (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label={`Actions for ${a.name}`} />}>
              {pending ? <Spinner /> : <MoreVerticalIcon />}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem render={<Link href={`/agencies/${a.id}`} />}>
                  <EyeIcon />
                  View
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => actions.onEdit(a)}>
                  <PencilIcon />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {a.status === "ACTIVE" ? (
                  <DropdownMenuItem variant="destructive" disabled={pending} onClick={() => actions.onDeactivate(a)}>
                    <PowerOffIcon />
                    Deactivate
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem disabled={pending} onClick={() => actions.onActivate(a)}>
                    <PowerIcon />
                    Activate
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
  },
];
