import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { getMessagingProvider } from "@/lib/messaging";
import type { BroadcastChannel } from "@/lib/messaging/types";
import { prisma } from "@/lib/prisma";

// Recipients sent in parallel per round, and rounds' size: small enough not to hammer the vendor, big enough to finish a few thousand in reasonable time.
const CHUNK = 50;

// Sends a draft broadcast (or retries one with failures): every PENDING recipient, plus the FAILED ones on a retry, goes through the messaging provider in rounds of 50.
// Each result is saved on its recipient row; a recipient tied to a case also gets a message-log entry so it shows on the case timeline. The broadcast is claimed
// first (DRAFT / FAILED / DONE-with-failures -> SENDING) so two clicks can't send twice. It ends DONE, or FAILED when nothing at all could be sent. Admin only.
export const POST = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const found = await prisma.broadcast.findUnique({ where: { id }, select: { id: true, channel: true, templateId: true, status: true, failed: true } });
  if (!found) return NextResponse.json({ error: "Broadcast not found" }, { status: 404 });
  // A finished broadcast can only be sent again to retry its failed recipients.
  if (found.status === "DONE" && found.failed === 0) return NextResponse.json({ error: "This broadcast was already sent" }, { status: 409 });

  const claimed = await prisma.broadcast.updateMany({ where: { id, status: { in: ["DRAFT", "FAILED", "DONE"] } }, data: { status: "SENDING" } });
  if (claimed.count !== 1) return NextResponse.json({ error: "This broadcast is already being sent" }, { status: 409 });

  const channel = found.channel as BroadcastChannel;
  const retrying = found.status !== "DRAFT";
  let sent = 0;
  let failed = 0;
  try {
    // Chosen inside the try so a bad MESSAGING_PROVIDER setting puts the broadcast back instead of leaving it stuck as SENDING.
    const provider = getMessagingProvider();
    // Walks the recipients in id order so a long run is resumable and each recipient is handled once.
    let cursor: string | undefined;
    for (;;) {
      const batch = await prisma.broadcastRecipient.findMany({
        where: { broadcastId: id, status: { in: retrying ? ["PENDING", "FAILED"] : ["PENDING"] } },
        orderBy: { id: "asc" },
        take: CHUNK,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (batch.length === 0) break;
      cursor = batch[batch.length - 1].id;

      const results = await Promise.all(
        batch.map(async (r) => {
          try {
            await provider.send({ channel, to: r.mobile, text: r.text });
            return { r, error: null as string | null };
          } catch (e) {
            return { r, error: (e instanceof Error ? e.message : "Send failed").slice(0, 200) };
          }
        }),
      );
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        for (const { r, error } of results) {
          await tx.broadcastRecipient.update({ where: { id: r.id }, data: error ? { status: "FAILED", error } : { status: "SENT", error: null, sentAt: now } });
        }
        const logs = results.filter((x) => !x.error && x.r.loanId).map(({ r }) => ({ loanId: r.loanId as string, templateId: found.templateId, agentId: auth.user.id, channel, text: r.text.slice(0, 1500) }));
        if (logs.length) await tx.messageLog.createMany({ data: logs });
      });
      sent += results.filter((x) => !x.error).length;
      failed += results.filter((x) => x.error).length;
    }
  } catch (error) {
    // Something broke mid-run (database, provider config): put the broadcast back so it can be retried; what was already sent stays recorded.
    // Only a broadcast still SENDING moves on; this run owns that claim.
    await prisma.broadcast.updateMany({ where: { id, status: "SENDING" }, data: { status: "FAILED" } });
    throw error;
  }

  // Totals come from the rows, so a retry's earlier successes are counted too.
  const [totalSent, totalFailed] = await Promise.all([
    prisma.broadcastRecipient.count({ where: { broadcastId: id, status: "SENT" } }),
    prisma.broadcastRecipient.count({ where: { broadcastId: id, status: "FAILED" } }),
  ]);
  const status = totalSent === 0 && totalFailed > 0 ? "FAILED" : "DONE";
  await prisma.broadcast.updateMany({ where: { id, status: "SENDING" }, data: { status, sent: totalSent, failed: totalFailed, sentAt: new Date() } });
  await logAudit(auth.user.id, "broadcast.send", "Broadcast", id, { channel, sent, failed, retry: retrying });
  return NextResponse.json({ status, sent: totalSent, failed: totalFailed });
};
