import type { Broadcast } from "@/generated/prisma/client";
import type { BroadcastItem } from "@/features/broadcasts/types";
import type { BroadcastChannel } from "@/lib/messaging/types";

// Shapes a Broadcast row for the API; `skipped` (recipients never messaged) and the creator's name are looked up by the caller.
export const toBroadcastItem = (b: Broadcast, skipped: number, createdBy: string | null): BroadcastItem => ({
  id: b.id,
  name: b.name,
  channel: b.channel as BroadcastChannel,
  status: b.status,
  body: b.body,
  total: b.total,
  sent: b.sent,
  failed: b.failed,
  skipped,
  createdBy,
  createdAt: b.createdAt.toISOString(),
  sentAt: b.sentAt?.toISOString() ?? null,
});
