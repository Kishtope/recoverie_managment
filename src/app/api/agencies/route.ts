import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { toDbDate } from "@/lib/dates";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { createAgencySchema } from "@/features/agencies/schemas";
import type { AgencyListResponse } from "@/features/agencies/types";
import { agencySelect, toAgencyItem } from "./item";
import { checkOwner, isUniqueError } from "./owner";

// Lists agencies with a status filter (all / active / inactive), search by name, contact person, city or mobile, and paging. Each row carries its
// member and active-case counts; `counts` fills the status toggle. Admin only.
export const GET = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const sp = new URL(req.url).searchParams;
  const status = sp.get("status") === "active" ? "ACTIVE" : sp.get("status") === "inactive" ? "INACTIVE" : null;
  const q = sp.get("q")?.trim();
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(sp.get("pageSize") ?? "10", 10) || 10));

  const search: Prisma.AgencyWhereInput = q
    ? { OR: [{ name: { contains: q } }, { contactPerson: { contains: q } }, { city: { contains: q } }, { mobile: { contains: q } }] }
    : {};
  const where: Prisma.AgencyWhereInput = { AND: [search, status ? { status } : {}] };

  const [items, total, grouped] = await Promise.all([
    prisma.agency.findMany({ where, select: agencySelect, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.agency.count({ where }),
    // Counts for the toggle follow the search but not the status filter.
    prisma.agency.groupBy({ by: ["status"], where: search, _count: { _all: true } }),
  ]);
  const active = grouped.find((g) => g.status === "ACTIVE")?._count._all ?? 0;
  const inactive = grouped.find((g) => g.status === "INACTIVE")?._count._all ?? 0;

  const body: AgencyListResponse = { items: items.map(toAgencyItem), total, page, pageSize, counts: { all: active + inactive, active, inactive } };
  return NextResponse.json(body);
};

// Creates an agency. When an owner is given, that user is linked to the agency in the same transaction (agencyId on the user, ownerUserId on the agency).
// Instead of picking an owner, the Admin may send `newOwner`: that Agency owner login is then created in the same transaction (reporting to the
// creating Admin, like any non-Admin user) and linked as the owner. A duplicate name, a duplicate owner email / mobile or an owner who already owns another agency is a 409. Admin only.
export const POST = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const parsed = createAgencySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { access, ownerUserId, newOwner, agreementStart, agreementEnd, ...rest } = parsed.data;

  if (await prisma.agency.findUnique({ where: { name: rest.name }, select: { id: true } })) {
    return NextResponse.json({ error: "An agency with this name already exists" }, { status: 409 });
  }
  if (ownerUserId) {
    const problem = await checkOwner(ownerUserId, null);
    if (problem) return NextResponse.json({ error: problem.error }, { status: problem.status });
  }
  // Each company + branch once, even if the form sent a pair twice.
  const coverage = [...new Map((access ?? []).map((a) => [`${a.company}|${a.branch}`, a])).values()];

  // Hashed before the transaction so the bcrypt work does not hold it open.
  const newOwnerHash = newOwner ? await hashPassword(newOwner.password) : null;
  let newOwnerId: string | null = null;

  try {
    const created = await prisma.$transaction(async (tx) => {
      // The new owner first, so the agency can point at them; they are linked back to the agency below.
      if (newOwner && newOwnerHash) {
        const owner = await tx.user.create({
          data: { name: newOwner.name, email: newOwner.email, mobile: newOwner.mobile, role: "AGENCY_OWNER", passwordHash: newOwnerHash, mustChangePassword: true, reportsToId: auth.user.id },
          select: { id: true },
        });
        newOwnerId = owner.id;
      }
      const linkedOwnerId = newOwnerId ?? ownerUserId ?? null;
      const agency = await tx.agency.create({
        data: {
          ...rest,
          ownerUserId: linkedOwnerId,
          agreementStart: agreementStart ? toDbDate(agreementStart) : null,
          agreementEnd: agreementEnd ? toDbDate(agreementEnd) : null,
          createdById: auth.user.id,
          access: coverage.length ? { create: coverage } : undefined,
        },
        select: { id: true },
      });
      if (linkedOwnerId) await tx.user.update({ where: { id: linkedOwnerId }, data: { agencyId: agency.id } });
      return tx.agency.findUniqueOrThrow({ where: { id: agency.id }, select: agencySelect });
    });
    if (newOwner && newOwnerId) await logAudit(auth.user.id, "user.create", "User", newOwnerId, { role: "AGENCY_OWNER", email: newOwner.email, agencyId: created.id });
    await logAudit(auth.user.id, "agency.create", "Agency", created.id, { name: created.name, ownerUserId: newOwnerId ?? ownerUserId ?? null });
    return NextResponse.json({ agency: toAgencyItem(created) }, { status: 201 });
  } catch (e) {
    if (isUniqueError(e) && newOwner) return NextResponse.json({ error: "A user with this email or mobile already exists" }, { status: 409 });
    if (isUniqueError(e)) return NextResponse.json({ error: "That name or owner is already used by another agency" }, { status: 409 });
    throw e;
  }
};
