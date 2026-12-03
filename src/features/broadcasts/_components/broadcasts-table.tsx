import { EyeIcon, RotateCcwIcon, SendIcon } from "lucide-react";
import { format } from "date-fns";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { DataTableColumn } from "@/components/data-table";
import type { BroadcastItem, BroadcastStatus } from "../types";

// Label and badge style for each broadcast status.
export const STATUS_BADGE: Record<BroadcastStatus, { label: string; variant: "secondary" | "outline" | "destructive" | "default" }> = {
  DRAFT: { label: "Draft", variant: "outline" },
  SENDING: { label: "Sending…", variant: "default" },
  DONE: { label: "Sent", variant: "secondary" },
  FAILED: { label: "Failed", variant: "destructive" },
};

// What a row can do. `sendingId` is the broadcast being sent right now (its button shows a spinner).
export type BroadcastRowActions = {
  onView: (b: BroadcastItem) => void;
  onSend: (b: BroadcastItem) => void;
  sendingId: string | null;
};

// Two-letter channel tag for the avatar.
const CHANNEL_LABEL = { WHATSAPP: "WhatsApp", SMS: "SMS" } as const;

// Columns of the broadcasts table: name with its message underneath, channel, status, results, who and when, and the row actions (View, Send / Retry failed).
export const getBroadcastColumns = (actions: BroadcastRowActions): DataTableColumn<BroadcastItem>[] => [
  {
    key: "broadcast",
    header: "Broadcast",
    cell: (b) => (
      <div className="flex min-w-56 max-w-md items-center gap-3">
        <Avatar>
          <AvatarFallback className="text-xs">{b.channel === "SMS" ? "SMS" : "WA"}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{b.name}</span>
          <span className="line-clamp-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{b.body}</span>
        </div>
      </div>
    ),
  },
  { key: "channel", header: "Channel", cell: (b) => CHANNEL_LABEL[b.channel] },
  { key: "status", header: "Status", cell: (b) => <Badge variant={STATUS_BADGE[b.status].variant}>{STATUS_BADGE[b.status].label}</Badge> },
  {
    key: "results",
    header: "Results",
    cell: (b) => (
      <span className="tabular-nums">
        {b.sent} sent{b.failed > 0 && <span className="text-destructive"> · {b.failed} failed</span>}
        <span className="text-muted-foreground"> · {b.skipped} skipped · {b.total} ready</span>
      </span>
    ),
  },
  { key: "createdBy", header: "Created by", cell: (b) => b.createdBy ?? "-" },
  { key: "createdAt", header: "Created", cell: (b) => format(new Date(b.createdAt), "dd MMM yyyy, hh:mm a") },
  {
    key: "actions",
    header: "",
    className: "text-right",
    cell: (b) => {
      const sending = actions.sendingId === b.id || b.status === "SENDING";
      const canSend = b.status === "DRAFT" || b.status === "FAILED" || (b.status === "DONE" && b.failed > 0);
      const retry = b.status !== "DRAFT";
      return (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => actions.onView(b)}>
            <EyeIcon data-icon="inline-start" />
            View
          </Button>
          {canSend && (
            <Button size="sm" variant="outline" disabled={sending} onClick={() => actions.onSend(b)}>
              {sending ? <Spinner data-icon="inline-start" /> : retry ? <RotateCcwIcon data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
              {retry ? "Retry failed" : "Send"}
            </Button>
          )}
        </div>
      );
    },
  },
];
