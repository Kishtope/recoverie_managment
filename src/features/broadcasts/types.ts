import type { BroadcastChannel } from "@/lib/messaging/types";

export type BroadcastStatus = "DRAFT" | "SENDING" | "DONE" | "FAILED";
export type BroadcastRecipientStatus = "PENDING" | "SENT" | "FAILED" | "SKIPPED";

// One row of the Broadcasts list.
export type BroadcastItem = {
  id: string;
  name: string;
  channel: BroadcastChannel;
  status: BroadcastStatus;
  body: string;
  total: number; // recipients that could be messaged (skipped ones are counted separately)
  sent: number;
  failed: number;
  skipped: number; // do-not-call, no mobile, or a placeholder the case has no value for
  createdBy: string | null;
  createdAt: string;
  sentAt: string | null;
};

export type BroadcastListResponse = { items: BroadcastItem[]; total: number; page: number; pageSize: number };

// What a draft would do, before anything is saved: counts, why people are skipped, and the first messages as examples.
export type BroadcastPreview = {
  sendable: number;
  skipped: number;
  skippedReasons: Record<string, number>;
  invalidNumbers: string[]; // pasted entries that are not 10-digit mobile numbers
  sample: { customerName: string | null; mobile: string; text: string }[];
};

// One recipient row of a Broadcast (the mobile is masked).
export type BroadcastRecipientItem = {
  id: string;
  customerName: string | null;
  mobile: string;
  text: string;
  status: BroadcastRecipientStatus;
  error: string | null;
  sentAt: string | null;
};

export type BroadcastDetailResponse = {
  broadcast: BroadcastItem;
  recipients: { items: BroadcastRecipientItem[]; total: number; page: number; pageSize: number };
};
