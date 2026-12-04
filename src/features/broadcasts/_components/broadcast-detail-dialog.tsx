"use client";

import { useState } from "react";
import { LoadingView } from "@/components/entity-components/loading-view";
import { FormDialog } from "@/components/form-dialog";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { getErrorMessage } from "@/lib/get-error-message";
import { useGetBroadcast } from "../hooks/use-broadcasts";
import type { BroadcastRecipientItem, BroadcastRecipientStatus } from "../types";
import { STATUS_BADGE } from "./broadcasts-table";

// Rows of recipients per page.
const PAGE_SIZE = 10;

// Filter choices for the recipients list; "all" shows everyone.
const FILTERS = [
  { value: "all", label: "All" },
  { value: "SENT", label: "Sent" },
  { value: "FAILED", label: "Failed" },
  { value: "SKIPPED", label: "Skipped" },
  { value: "PENDING", label: "Pending" },
] as const;

const RECIPIENT_BADGE: Record<BroadcastRecipientStatus, "secondary" | "outline" | "destructive"> = { SENT: "secondary", PENDING: "outline", SKIPPED: "outline", FAILED: "destructive" };

// Columns of the recipients table: who (masked number), the message, the status and the reason when it was skipped or failed.
const columns: DataTableColumn<BroadcastRecipientItem>[] = [
  {
    key: "to",
    header: "To",
    cell: (r) => (
      <div className="flex min-w-32 flex-col">
        <span className="font-medium">{r.customerName ?? "Pasted number"}</span>
        <span className="text-xs text-muted-foreground tabular-nums">{r.mobile}</span>
      </div>
    ),
  },
  { key: "text", header: "Message", cell: (r) => <span className="line-clamp-2 min-w-56 max-w-md text-sm [overflow-wrap:anywhere]">{r.text}</span> },
  { key: "status", header: "Status", cell: (r) => <Badge variant={RECIPIENT_BADGE[r.status]}>{r.status.charAt(0) + r.status.slice(1).toLowerCase()}</Badge> },
  { key: "error", header: "Note", cell: (r) => (r.error ? <span className="text-xs text-muted-foreground">{r.error}</span> : "-") },
];

/**
 * @component BroadcastDetailDialog
 * @description Read-only look at one broadcast: its counts and the recipients (numbers masked), filterable by status and paged.
 * @param broadcastId The broadcast to show; null keeps the dialog closed.
 */
export const BroadcastDetailDialog = ({ broadcastId, onClose }: { broadcastId: string | null; onClose: () => void }) => {
  const [status, setStatus] = useState<"all" | BroadcastRecipientStatus>("all");
  const [page, setPage] = useState(1);
  const { data, isPending, isError, error, isPlaceholderData } = useGetBroadcast(broadcastId, page, PAGE_SIZE, status === "all" ? undefined : status);

  const b = data?.broadcast;
  const totalPages = data ? Math.max(1, Math.ceil(data.recipients.total / data.recipients.pageSize)) : 1;

  // Closing resets the filter and page so the next broadcast opens fresh.
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setStatus("all");
      setPage(1);
      onClose();
    }
  };

  return (
    <FormDialog
      open={!!broadcastId}
      onOpenChange={handleOpenChange}
      title={b?.name ?? "Broadcast"}
      description={b ? `${b.channel === "SMS" ? "SMS" : "WhatsApp"} · ${STATUS_BADGE[b.status].label} · ${b.sent} sent, ${b.failed} failed, ${b.skipped} skipped, ${b.total} ready` : undefined}
      footer={
        <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
          Close
        </Button>
      }
    >
      <div className="flex w-full min-w-0 flex-col gap-3 pb-4">
        {isPending ? (
          <LoadingView message="Loading broadcast…" className="min-h-40" />
        ) : isError ? (
          <p className="text-sm text-destructive">{getErrorMessage(error, "Couldn't load the broadcast.")}</p>
        ) : (
          <>
            {b && <p className="rounded-card border border-border bg-muted/40 p-3 text-sm [overflow-wrap:anywhere]">{b.body}</p>}
            <ToggleGroup
              variant="outline"
              value={[status]}
              onValueChange={(v) => {
                // Always one option stays selected: an empty array (re-click) is ignored.
                if (v.length) {
                  setStatus(v[0] as "all" | BroadcastRecipientStatus);
                  setPage(1);
                }
              }}
              className="flex-wrap"
            >
              {FILTERS.map((f) => (
                <ToggleGroupItem key={f.value} value={f.value}>
                  {f.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {data.recipients.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recipients with this status.</p>
            ) : (
              <DataTable columns={columns} rows={data.recipients.items} getRowKey={(r) => r.id} startIndex={(data.recipients.page - 1) * data.recipients.pageSize} className={isPlaceholderData ? "opacity-60" : undefined} />
            )}
            {totalPages > 1 && (
              <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
                <span>
                  Page {page} of {totalPages}
                </span>
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button size="sm" variant="outline" disabled={page >= totalPages || isPlaceholderData} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </FormDialog>
  );
};
