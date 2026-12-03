import { MoreVerticalIcon, PencilIcon, PowerIcon, PowerOffIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import type { DataTableColumn } from "@/components/data-table";
import type { MessageTemplateItem } from "../types";

// What a row can do. `pendingId` is the template a status change or delete is running for (its button shows a spinner).
export type TemplateRowActions = {
  onEdit: (t: MessageTemplateItem) => void;
  onToggle: (t: MessageTemplateItem) => void;
  onDelete: (t: MessageTemplateItem) => void;
  pendingId: string | null;
};

// Columns of the message templates table: name with its text underneath, status, and a row menu (Edit, Activate / Deactivate, Delete; deleting asks first, in the section).
export const getMessageTemplateColumns = (actions: TemplateRowActions): DataTableColumn<MessageTemplateItem>[] => [
  {
    key: "template",
    header: "Template",
    cell: (t) => (
      <div className="min-w-64 max-w-xl">
        <div className="font-medium">{t.name}</div>
        {t.description && <div className="text-xs [overflow-wrap:anywhere]">{t.description}</div>}
        <div className="line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">{t.body}</div>
        {t.tags.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {t.tags.map((tag) => (
              <Badge key={tag} variant="outline">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    cell: (t) => (
      <div className="flex flex-wrap gap-1">
        <Badge variant={t.active ? "secondary" : "outline"}>{t.active ? "Active" : "Inactive"}</Badge>
        {t.adminOnly && <Badge variant="outline">Admin only</Badge>}
      </div>
    ),
  },
  {
    key: "actions",
    header: "",
    className: "text-right",
    cell: (t) => {
      const pending = actions.pendingId === t.id;
      return (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label="Template actions" />}>{pending ? <Spinner /> : <MoreVerticalIcon />}</DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => actions.onEdit(t)}>
                  <PencilIcon />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem disabled={pending} onClick={() => actions.onToggle(t)}>
                  {t.active ? <PowerOffIcon /> : <PowerIcon />}
                  {t.active ? "Deactivate" : "Activate"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" disabled={pending} onClick={() => actions.onDelete(t)}>
                  <Trash2Icon />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
  },
];
