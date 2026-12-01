import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AgencyOwnerOptions } from "@/features/agencies/types";

// Users who can be picked as an agency's owner: active Agency owners who do not own an agency yet. Pass ?agencyId= when editing so that agency's
// current owner stays in the list. Admin only.
export const GET = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const agencyId = new URL(req.url).searchParams.get("agencyId");
  const owners = await prisma.user.findMany({
    where: { role: "AGENCY_OWNER", status: "ACTIVE", OR: [{ ownedAgency: null }, ...(agencyId ? [{ ownedAgency: { id: agencyId } }] : [])] },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  const body: AgencyOwnerOptions = { owners };
  return NextResponse.json(body);
};
