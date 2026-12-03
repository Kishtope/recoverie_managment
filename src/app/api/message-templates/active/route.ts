import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { ActiveMessageTemplate } from "@/features/message-templates/types";

// The templates a caller can send: only active ones that are not Admin-only, by name. Read-only.
export const GET = async () => {
  const auth = await requireUser(["AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;

  const items: ActiveMessageTemplate[] = await prisma.messageTemplate.findMany({ where: { active: true, adminOnly: false }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return NextResponse.json({ items });
};
