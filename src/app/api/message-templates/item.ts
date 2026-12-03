import type { MessageTemplate } from "@/generated/prisma/client";
import type { MessageTemplateItem } from "@/features/message-templates/types";

// Shapes a template row for the API.
export const toTemplateItem = (t: MessageTemplate): MessageTemplateItem => ({
  id: t.id,
  name: t.name,
  body: t.body,
  description: t.description,
  tags: Array.isArray(t.tags) ? t.tags.filter((x): x is string => typeof x === "string") : [],
  adminOnly: t.adminOnly,
  active: t.active,
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});
