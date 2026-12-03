import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { prepareMessage } from "@/lib/messages";
import { prisma } from "@/lib/prisma";
import { sendMessageSchema } from "@/features/message-templates/schemas";
import type { MessagePreview, SendMessageResponse } from "@/features/message-templates/types";

// What is stopping a prepared message from being sent, in words the caller can act on (null when it can go).
const problemWith = (missing: string[], url: string | null) => {
  if (missing.length) return `This case has no value for ${missing.map((m) => `{${m}}`).join(", ")}. Pick another template.`;
  if (!url) return "There is no usable mobile number on this case.";
  return null;
};

// Previews a template filled in for this case (the caller's own, active case only). Nothing is saved or sent.
export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const templateId = new URL(req.url).searchParams.get("templateId") ?? "";
  if (!templateId) return NextResponse.json({ error: "Choose a template" }, { status: 400 });

  const prepared = await prepareMessage(id, templateId, auth.user.id);
  if (prepared.failure) return NextResponse.json({ error: prepared.failure.error }, { status: prepared.failure.status });
  const problem = problemWith(prepared.missing, prepared.url);
  const body: MessagePreview = { text: prepared.text, missing: prepared.missing, canSend: problem === null, problem };
  return NextResponse.json(body);
};

// Logs a WhatsApp message to the customer and returns the wa.me link for the browser to open. The caller must own the case; closed loans and do-not-call customers are refused.
// The customer's real number is only ever inside that link, built here.
export const POST = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = sendMessageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const prepared = await prepareMessage(id, parsed.data.templateId, auth.user.id);
  if (prepared.failure) return NextResponse.json({ error: prepared.failure.error }, { status: prepared.failure.status });
  const problem = problemWith(prepared.missing, prepared.url);
  if (problem || !prepared.url) return NextResponse.json({ error: problem ?? "Message can't be sent" }, { status: 409 });

  const log = await prisma.messageLog.create({ data: { loanId: id, templateId: prepared.template.id, agentId: auth.user.id, channel: "WHATSAPP", text: prepared.text } });
  await logAudit(auth.user.id, "message.send", "Loan", id, { templateId: prepared.template.id, channel: "WHATSAPP" });

  const body: SendMessageResponse = {
    message: { id: log.id, text: log.text, channel: log.channel, templateName: prepared.template.name, agent: { id: auth.user.id, name: auth.user.name }, createdAt: log.createdAt.toISOString() },
    url: prepared.url,
  };
  return NextResponse.json(body, { status: 201 });
};
