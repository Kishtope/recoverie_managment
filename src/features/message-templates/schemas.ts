import { z } from "zod";

// Body of POST /api/message-templates: a new template. {name}, {amount}, {agreementNo}, {dueDate} and {ptpDate} are filled in when a caller sends it.
export const messageTemplateSchema = z.object({
  name: z.string().trim().min(2, "Give the template a name").max(80, "Keep the name under 80 characters"),
  body: z.string().trim().min(5, "Write the message (at least 5 characters)").max(1000, "Keep the message under 1000 characters"),
  // A short note on when to use the template; blank clears it.
  description: z.string().trim().max(300, "Keep the description under 300 characters").optional(),
  // Category tags (e.g. PTP, Reminder): up to 8 of at most 20 characters; repeats (ignoring case) are dropped.
  tags: z
    .array(z.string().trim().min(1, "A tag can't be blank").max(20, "Keep each tag under 20 characters"))
    .max(8, "Use at most 8 tags")
    .transform((tags) => tags.filter((t, i) => tags.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i))
    .optional(),
  // Admin-only templates are hidden from callers and can only be used in a Broadcast.
  adminOnly: z.boolean().optional(),
  active: z.boolean().optional(),
});
export type MessageTemplateInput = z.input<typeof messageTemplateSchema>;

// Body of PATCH /api/message-templates/[id]: any of the fields above.
export const updateMessageTemplateSchema = messageTemplateSchema.partial().refine((v) => Object.keys(v).length > 0, "Nothing to change");
export type UpdateMessageTemplateInput = z.input<typeof updateMessageTemplateSchema>;

// Body of POST /api/loans/[id]/messages: which template to send.
export const sendMessageSchema = z.object({ templateId: z.string().min(1, "Choose a template") });
export type SendMessageInput = z.input<typeof sendMessageSchema>;
