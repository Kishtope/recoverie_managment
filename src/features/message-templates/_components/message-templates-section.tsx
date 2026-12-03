"use client";

import { useMemo, useState } from "react";
import { MessageSquareTextIcon, PlusIcon } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/data-table";
import { FilterSelect } from "@/components/filter-select";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { getErrorMessage } from "@/lib/get-error-message";
import { useGetMessageTemplates } from "../hooks/use-message-templates";
import { useDeleteMessageTemplate, useUpdateMessageTemplate } from "../hooks/use-message-mutations";
import type { MessageTemplateItem } from "../types";
import { MessageTemplateFormDialog } from "./message-template-form-dialog";
import { getMessageTemplateColumns } from "./message-templates-table";

/**
 * @component MessageTemplatesSection
 * @description Admin section of the Settings page: the WhatsApp message templates callers can send from a case. Add, edit, activate / deactivate and delete; the list is short, so it is
 * one table with no paging.
 */
export const MessageTemplatesSection = () => {
  const { data, isPending, isError, error } = useGetMessageTemplates();
  const update = useUpdateMessageTemplate();
  const remove = useDeleteMessageTemplate();

  // Which dialog is open: the form (a new template, or the one being edited) or the delete confirmation.
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MessageTemplateItem | null>(null);
  const [deleting, setDeleting] = useState<MessageTemplateItem | null>(null);

  const openForm = (t: MessageTemplateItem | null) => {
    setEditing(t);
    setFormOpen(true);
  };

  // Tag filter: every tag used by some template, plus "All tags"; filtering is done here since the list is short.
  const [tagFilter, setTagFilter] = useState("all");
  const tagOptions = useMemo(
    () => [{ value: "all", label: "All tags" }, ...[...new Set((data ?? []).flatMap((t) => t.tags))].sort().map((t) => ({ value: t, label: t }))],
    [data],
  );
  const rows = useMemo(() => (data ?? []).filter((t) => tagFilter === "all" || t.tags.includes(tagFilter)), [data, tagFilter]);

  const columns = useMemo(
    () =>
      getMessageTemplateColumns({
        onEdit: openForm,
        onToggle: (t) => update.mutate({ id: t.id, active: !t.active }),
        onDelete: setDeleting,
        pendingId: update.isPending ? (update.variables?.id ?? null) : remove.isPending ? (remove.variables ?? null) : null,
      }),
    [update, remove],
  );

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <MessageSquareTextIcon className="size-5" />
            </span>
            <div className="flex flex-col gap-1">
              <CardTitle>Message templates</CardTitle>
              <CardDescription>WhatsApp messages callers can send to a customer from a case. Placeholders such as {"{name}"} and {"{amount}"} are filled in per case.</CardDescription>
            </div>
          </div>
          <Button variant="accent" onClick={() => openForm(null)}>
            <PlusIcon data-icon="inline-start" />
            New template
          </Button>
        </div>

        {isPending ? (
          <LoadingView message="Loading templates…" />
        ) : isError ? (
          <ErrorView message={getErrorMessage(error, "Couldn't load templates.")} />
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No templates yet. Add one so callers can message customers.</p>
        ) : (
          <>
            {tagOptions.length > 1 && <FilterSelect value={tagOptions.some((o) => o.value === tagFilter) ? tagFilter : "all"} onChange={setTagFilter} options={tagOptions} ariaLabel="Filter by tag" className="w-44" />}
            {rows.length === 0 ? <p className="text-sm text-muted-foreground">No template has this tag.</p> : <DataTable columns={columns} rows={rows} getRowKey={(t) => t.id} />}
          </>
        )}
      </CardContent>

      <MessageTemplateFormDialog open={formOpen} onOpenChange={setFormOpen} template={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this template?</AlertDialogTitle>
            <AlertDialogDescription>Callers will no longer see it. Messages already sent keep their text. To hide it for now, deactivate it instead.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) remove.mutate(deleting.id);
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};
