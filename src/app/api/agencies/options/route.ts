import { NextResponse } from "next/server";
import { requireUser, userScopeWhere } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AgencyOption } from "@/features/agencies/types";

// Agencies the caller can allocate cases to: active agencies with at least one active Agent / Caller inside the caller's scope, with that member
// count. Feeds the agency picker of Bulk-allocate and Bulk-reassign. Admin and Manager only (the full agencies list is Admin only).
export const GET = async () => {
  const auth = await requireUser(["ADMIN", "MANAGER"]);
  if ("error" in auth) return auth.error;

  const members = await prisma.user.groupBy({
    by: ["agencyId"],
    where: { AND: [userScopeWhere(auth.user), { agencyId: { not: null }, status: "ACTIVE", role: { in: ["AGENT", "CALLER"] }, agency: { is: { status: "ACTIVE" } } }] },
    _count: { _all: true },
  });
  const counts = new Map(members.map((m) => [m.agencyId as string, m._count._all]));
  const agencies = counts.size ? await prisma.agency.findMany({ where: { id: { in: [...counts.keys()] } }, select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] }) : [];

  const items: AgencyOption[] = agencies.map((a) => ({ id: a.id, name: a.name, members: counts.get(a.id) ?? 0 }));
  return NextResponse.json({ items });
};
