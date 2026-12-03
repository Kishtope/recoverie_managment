import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { loadAudienceLoans, parseNumbers, planRecipients, summarisePlan } from "@/lib/broadcast";
import { prisma } from "@/lib/prisma";
import { broadcastSchema, MAX_BROADCAST_RECIPIENTS } from "@/features/broadcasts/schemas";
import type { BroadcastListResponse } from "@/features/broadcasts/types";
import { toBroadcastItem } from "./item";

// Lists broadcasts, newest first, paged. Admin only.
export const GET = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const sp = new URL(req.url).searchParams;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(sp.get("pageSize")) || 10));

  const [rows, total] = await Promise.all([
    prisma.broadcast.findMany({ orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.broadcast.count(),
  ]);
  const ids = rows.map((r) => r.id);
  const [skippedRows, people] = await Promise.all([
    prisma.broadcastRecipient.groupBy({ by: ["broadcastId"], where: { broadcastId: { in: ids }, status: "SKIPPED" }, _count: { _all: true } }),
    prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.createdById))] } }, select: { id: true, name: true } }),
  ]);
  const skipped = new Map(skippedRows.map((s) => [s.broadcastId, s._count._all]));
  const nameOf = new Map(people.map((p) => [p.id, p.name]));

  const body: BroadcastListResponse = { items: rows.map((r) => toBroadcastItem(r, skipped.get(r.id) ?? 0, nameOf.get(r.createdById) ?? null)), total, page, pageSize };
  return NextResponse.json(body);
};

// Saves a broadcast as a draft with its recipients: the open cases matching the filters (within the Admin's scope) and / or the pasted numbers, each with
// the message filled in. People who can't be messaged are saved as skipped with the reason. Nothing is sent until POST /api/broadcasts/[id]/send.
export const POST = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const parsed = broadcastSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid broadcast" }, { status: 400 });
  const v = parsed.data;

  const loans = v.useFilters ? await loadAudienceLoans(auth.user, v.filters) : [];
  const numbers = parseNumbers(v.numbers).valid;
  const plan = planRecipients(v.body, loans, numbers);
  if (plan.length > MAX_BROADCAST_RECIPIENTS) return NextResponse.json({ error: `That is more than ${MAX_BROADCAST_RECIPIENTS} recipients. Narrow the filters or split it in two.` }, { status: 400 });
  const { sendable } = summarisePlan(plan);
  if (sendable === 0) return NextResponse.json({ error: "Nobody can be messaged with these settings" }, { status: 400 });

  const broadcast = await prisma.$transaction(
    async (tx) => {
      const created = await tx.broadcast.create({
        data: { name: v.name, templateId: v.templateId ?? null, body: v.body, channel: v.channel, filters: v.useFilters ? v.filters : undefined, total: sendable, createdById: auth.user.id },
      });
      for (let i = 0; i < plan.length; i += 1000) {
        await tx.broadcastRecipient.createMany({
          data: plan.slice(i, i + 1000).map((r) => ({ broadcastId: created.id, loanId: r.loanId, customerName: r.customerName, mobile: r.mobile, text: r.text, status: r.status, error: r.error })),
        });
      }
      return created;
    },
    { timeout: 60_000 },
  );
  await logAudit(auth.user.id, "broadcast.create", "Broadcast", broadcast.id, { channel: v.channel, sendable, skipped: plan.length - sendable });
  return NextResponse.json({ broadcast: toBroadcastItem(broadcast, plan.length - sendable, auth.user.name) }, { status: 201 });
};
