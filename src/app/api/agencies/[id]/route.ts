import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { fromDbDate, toDbDate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { updateAgencySchema } from "@/features/agencies/schemas";
import type { AgencyDetailResponse } from "@/features/agencies/types";
import { agencySelect, toAgencyItem } from "../item";
import { checkOwner, isUniqueError } from "../owner";

// One agency with its members (newest 200 at most). Admin only.
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const [agency, members] = await Promise.all([
    prisma.agency.findUnique({ where: { id }, select: agencySelect }),
    prisma.user.findMany({ where: { agencyId: id }, select: { id: true, name: true, role: true, status: true, mobile: true }, orderBy: [{ name: "asc" }, { id: "asc" }], take: 200 }),
  ]);
  if (!agency) return NextResponse.json({ error: "Agency not found" }, { status: 404 });
  const body: AgencyDetailResponse = { agency: toAgencyItem(agency), members };
  return NextResponse.json(body);
};

// Edits an agency's details, owner and coverage, or switches it Active / Inactive. An Inactive agency gets no new allocations but keeps its open cases.
// Changing the owner moves the link in one transaction: the old owner's agencyId is cleared and the new owner's is set. When `access` is sent it
// replaces the whole coverage list. Admin only.
export const PATCH = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = updateAgencySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { access, ownerUserId, agreementStart, agreementEnd, ...rest } = parsed.data;

  const current = await prisma.agency.findUnique({ where: { id }, select: { id: true, status: true, ownerUserId: true, agreementStart: true, agreementEnd: true } });
  if (!current) return NextResponse.json({ error: "Agency not found" }, { status: 404 });

  // The dates as they will be after this edit (a day left out keeps its stored value), so one changed date can't cross the other.
  const start = agreementStart === undefined ? fromDbDate(current.agreementStart) : agreementStart;
  const end = agreementEnd === undefined ? fromDbDate(current.agreementEnd) : agreementEnd;
  if (start && end && end < start) return NextResponse.json({ error: "Agreement end can't be before the start" }, { status: 400 });

  if (rest.name) {
    const clash = await prisma.agency.findUnique({ where: { name: rest.name }, select: { id: true } });
    if (clash && clash.id !== id) return NextResponse.json({ error: "An agency with this name already exists" }, { status: 409 });
  }
  const ownerChanged = ownerUserId !== undefined && ownerUserId !== current.ownerUserId;
  if (ownerChanged && ownerUserId) {
    const problem = await checkOwner(ownerUserId, id);
    if (problem) return NextResponse.json({ error: problem.error }, { status: problem.status });
  }
  const coverage = access ? [...new Map(access.map((a) => [`${a.company}|${a.branch}`, a])).values()] : undefined;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (ownerChanged) {
        if (current.ownerUserId) await tx.user.update({ where: { id: current.ownerUserId }, data: { agencyId: null } });
        if (ownerUserId) await tx.user.update({ where: { id: ownerUserId }, data: { agencyId: id } });
      }
      if (coverage) {
        await tx.agencyAccess.deleteMany({ where: { agencyId: id } });
        if (coverage.length) await tx.agencyAccess.createMany({ data: coverage.map((a) => ({ ...a, agencyId: id })) });
      }
      return tx.agency.update({
        where: { id },
        data: {
          ...rest,
          ...(ownerUserId !== undefined && { ownerUserId }),
          ...(agreementStart !== undefined && { agreementStart: agreementStart ? toDbDate(agreementStart) : null }),
          ...(agreementEnd !== undefined && { agreementEnd: agreementEnd ? toDbDate(agreementEnd) : null }),
        },
        select: agencySelect,
      });
    });
    const statusChanged = rest.status !== undefined && rest.status !== current.status;
    await logAudit(
      auth.user.id,
      statusChanged ? "agency.status" : "agency.update",
      "Agency",
      id,
      statusChanged ? { from: current.status, to: rest.status } : { fields: Object.keys(parsed.data), ...(ownerChanged && { ownerFrom: current.ownerUserId, ownerTo: ownerUserId }) },
    );
    return NextResponse.json({ agency: toAgencyItem(updated) });
  } catch (e) {
    if (isUniqueError(e)) return NextResponse.json({ error: "That name or owner is already used by another agency" }, { status: 409 });
    throw e;
  }
};
