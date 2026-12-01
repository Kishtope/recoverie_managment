import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { DataTableColumn } from "@/components/data-table";
import { ROLE_LABELS } from "@/lib/constants";
import { getInitials } from "@/lib/get-initials";
import type { AgencyMember } from "../types";

// Columns of the members table on the agency page: who works under the agency, their role, mobile and whether the account is active.
export const agencyMembersColumns: DataTableColumn<AgencyMember>[] = [
  {
    key: "member",
    header: "Member",
    cell: (m) => (
      <div className="flex items-center gap-3">
        <Avatar>
          <AvatarFallback>{getInitials(m.name)}</AvatarFallback>
        </Avatar>
        <span className="truncate font-medium">{m.name}</span>
        {m.role === "AGENCY_OWNER" && <Badge variant="outline">Owner</Badge>}
      </div>
    ),
  },
  { key: "role", header: "Role", cell: (m) => ROLE_LABELS[m.role] },
  { key: "mobile", header: "Mobile", cell: (m) => m.mobile ?? "-" },
  { key: "status", header: "Status", cell: (m) => <Badge variant={m.status === "ACTIVE" ? "secondary" : "outline"}>{m.status === "ACTIVE" ? "Active" : "Disabled"}</Badge> },
];
