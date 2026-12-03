import { z } from "zod";
import { BROADCAST_CHANNELS } from "@/lib/messaging/types";

// The Cases filters a Broadcast audience can use (the same query keys the Cases list sends); anything else is ignored.
export const BROADCAST_FILTER_KEYS = ["q", "agentId", "company", "branch", "dpd", "productId", "outcome", "stage", "flag", "retailerId"] as const;

// Most recipients one Broadcast can hold; a bigger audience is narrowed with filters or split in two.
export const MAX_BROADCAST_RECIPIENTS = 5000;

// Who gets the message: the cases matching the filters (when `useFilters` is on) and / or customer numbers pasted one per line.
const audience = z.object({
  useFilters: z.boolean(),
  filters: z.record(z.string(), z.string()).default({}),
  numbers: z.string().max(100_000, "Too many numbers pasted").default(""),
});

const hasAudience = (v: { useFilters: boolean; numbers: string }) => v.useFilters || v.numbers.trim() !== "";
const audienceIssue = { message: "Choose cases by filter or paste at least one number", path: ["numbers"] };

// Body of POST /api/broadcasts/preview: only the audience and the text, to count recipients before saving anything.
export const broadcastPreviewSchema = audience.extend({ body: z.string().trim().min(5, "Write the message (at least 5 characters)").max(1000, "Keep the message under 1000 characters") }).refine(hasAudience, audienceIssue);
export type BroadcastPreviewInput = z.input<typeof broadcastPreviewSchema>;

// Body of POST /api/broadcasts: a new Broadcast, saved as a draft with its recipients. {name}, {amount}, {agreementNo}, {dueDate} and {ptpDate} are filled in per case.
export const broadcastSchema = audience
  .extend({
    name: z.string().trim().min(2, "Give the broadcast a name").max(80, "Keep the name under 80 characters"),
    channel: z.enum(BROADCAST_CHANNELS, { error: "Choose WhatsApp or SMS" }),
    templateId: z.string().min(1).optional(),
    body: z.string().trim().min(5, "Write the message (at least 5 characters)").max(1000, "Keep the message under 1000 characters"),
  })
  .refine(hasAudience, audienceIssue);
export type BroadcastInput = z.input<typeof broadcastSchema>;
