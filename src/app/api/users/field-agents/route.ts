import { NextResponse } from "next/server";
import { requireUser, userScopeWhere } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Active field agents inside the caller's user scope (Admin all, Manager their team and branches, Agency owner their agency). Feeds the "Assign" picker.
export const GET = async () => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER"]);
  if ("error" in auth) return auth.error;

  const agents = await prisma.user.findMany({
    where: { AND: [userScopeWhere(auth.user), { status: "ACTIVE", role: "FIELD_AGENT" }] },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ agents });
};
