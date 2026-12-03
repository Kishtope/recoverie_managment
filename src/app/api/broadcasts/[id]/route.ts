import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { maskMobile } from "@/lib/mask";
import { prisma } from "@/lib/prisma";
import type { BroadcastDetailResponse, BroadcastRecipientStatus } from "@/features/broadcasts/types";
import { toBroadcastItem } from "../item";

const STATUSES = ["PENDING", "SENT", "FAILED", "SKIPPED"] as const;

// One broadcast with a page of its recipients (numbers masked), optionally only those with one status. Admin only.
export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const broadcast = await prisma.broadcast.findUnique({ where: { id } });
  if (!broadcast) return NextResponse.json({ error: "Broadcast not found" }, { status: 404 });

  const sp = new URL(req.url).searchParams;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(sp.get("pageSize")) || 20));
  const status = (STATUSES as readonly string[]).includes(sp.get("status") ?? "") ? (sp.get("status") as BroadcastRecipientStatus) : undefined;
  const where = { broadcastId: id, ...(status ? { status } : {}) };

  const [rows, total, skipped, creator] = await Promise.all([
    prisma.broadcastRecipient.findMany({ where, orderBy: { id: "asc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.broadcastRecipient.count({ where }),
    prisma.broadcastRecipient.count({ where: { broadcastId: id, status: "SKIPPED" } }),
    prisma.user.findUnique({ where: { id: broadcast.createdById }, select: { name: true } }),
  ]);

  const body: BroadcastDetailResponse = {
    broadcast: toBroadcastItem(broadcast, skipped, creator?.name ?? null),
    recipients: {
      items: rows.map((r) => ({ id: r.id, customerName: r.customerName, mobile: maskMobile(r.mobile) ?? "-", text: r.text, status: r.status, error: r.error, sentAt: r.sentAt?.toISOString() ?? null })),
      total,
      page,
      pageSize,
    },
  };
  return NextResponse.json(body);
};
