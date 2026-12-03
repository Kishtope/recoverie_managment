import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { messageTemplateSchema } from "@/features/message-templates/schemas";
import type { MessageTemplateItem } from "@/features/message-templates/types";
import { toTemplateItem } from "./item";

// Lists every message template, active first. Admin only.
export const GET = async () => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const rows = await prisma.messageTemplate.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  const items: MessageTemplateItem[] = rows.map(toTemplateItem);
  return NextResponse.json({ items });
};

// Creates a template. Names are unique so callers can tell them apart in the picker. Admin only.
export const POST = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const parsed = messageTemplateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid template" }, { status: 400 });
  const v = parsed.data;

  const clash = await prisma.messageTemplate.findUnique({ where: { name: v.name }, select: { id: true } });
  if (clash) return NextResponse.json({ error: "A template with this name already exists" }, { status: 409 });

  const created = await prisma.messageTemplate.create({
    data: { name: v.name, body: v.body, description: v.description || null, tags: v.tags ?? [], adminOnly: v.adminOnly ?? false, active: v.active ?? true, createdById: auth.user.id },
  });
  await logAudit(auth.user.id, "message_template.create", "MessageTemplate", created.id);
  return NextResponse.json({ template: toTemplateItem(created) }, { status: 201 });
};
