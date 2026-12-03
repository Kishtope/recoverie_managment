import { MoreVerticalIcon, PencilIcon, PowerIcon, PowerOffIcon, PackageIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import type { DataTableColumn } from "@/components/data-table";
import type { ProductItem } from "../types";

// What a row can do. `pendingId` is the product a status change is running for (its button shows a spinner).
export type ProductRowActions = {
  onEdit: (p: ProductItem) => void;
  onToggle: (p: ProductItem) => void;
  pendingId: string | null;
};

// Formats the manual product value in rupees, or "-" when none was entered.
const formatValue = (v: number | null) => (v === null ? "-" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v));

// Columns of the products table: code with its name underneath, value, how many cases use it, status and a row menu (Edit, Activate / Deactivate).
export const getProductColumns = (actions: ProductRowActions): DataTableColumn<ProductItem>[] => [
  {
    key: "product",
    header: "Product",
    cell: (p) => (
      <div className="flex min-w-48 items-center gap-3">
        <Avatar>
          <AvatarFallback>
            <PackageIcon className="size-4" />
          </AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <span className="font-medium">{p.code}</span>
          <span className="text-xs text-muted-foreground">{p.name}</span>
        </div>
      </div>
    ),
  },
  { key: "value", header: "Product value", cell: (p) => formatValue(p.value) },
  { key: "loans", header: "Cases", cell: (p) => p.loanCount.toLocaleString("en-IN") },
  { key: "status", header: "Status", cell: (p) => <Badge variant={p.active ? "secondary" : "outline"}>{p.active ? "Active" : "Inactive"}</Badge> },
  {
    key: "actions",
    header: "",
    className: "text-right",
    cell: (p) => {
      const pending = actions.pendingId === p.id;
      return (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label="Product actions" />}>{pending ? <Spinner /> : <MoreVerticalIcon />}</DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => actions.onEdit(p)}>
                  <PencilIcon />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem disabled={pending} onClick={() => actions.onToggle(p)}>
                  {p.active ? <PowerOffIcon /> : <PowerIcon />}
                  {p.active ? "Deactivate" : "Activate"}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
  },
];
