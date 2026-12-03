import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateMessageTemplateSchema } from "@/features/message-templates/schemas";
import { toTemplateItem } from "../item";

// Edits a template or switches it active / inactive. Messages already sent keep the text they were sent with. Admin only.
export const PATCH = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = updateMessageTemplateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid template" }, { status: 400 });

  const current = await prisma.messageTemplate.findUnique({ where: { id }, select: { id: true } });
  if (!current) return NextResponse.json({ error: "Template not found" }, { status: 404 });
  if (parsed.data.name) {
    const clash = await prisma.messageTemplate.findFirst({ where: { name: parsed.data.name, NOT: { id } }, select: { id: true } });
    if (clash) return NextResponse.json({ error: "A template with this name already exists" }, { status: 409 });
  }

  // A blank description clears it.
  const { description, ...rest } = parsed.data;
  const updated = await prisma.messageTemplate.update({ where: { id }, data: { ...rest, ...(description !== undefined ? { description: description || null } : {}) } });
  await logAudit(auth.user.id, "message_template.update", "MessageTemplate", id, { fields: Object.keys(parsed.data) });
  return NextResponse.json({ template: toTemplateItem(updated) });
};

// Deletes a template. The log of messages already sent is kept (it just no longer names the template). Admin only.
export const DELETE = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const current = await prisma.messageTemplate.findUnique({ where: { id }, select: { id: true } });
  if (!current) return NextResponse.json({ error: "Template not found" }, { status: 404 });
  await prisma.messageTemplate.delete({ where: { id } });
  await logAudit(auth.user.id, "message_template.delete", "MessageTemplate", id);
  return NextResponse.json({ ok: true });
};
