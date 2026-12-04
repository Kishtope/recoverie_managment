import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { requireUser, fieldVisitScopeWhere, loanScopeWhere } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { toDbDate, todayIst } from "@/lib/dates";
import { visitBlockReason } from "@/lib/field-visit";
import { fieldVisitFilterWhere, fieldVisitSelect, toFieldVisitItem } from "@/lib/field-visit-item";
import { notify } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { createFieldVisitSchema } from "@/features/field-visits/schemas";
import { FIELD_VISIT_FILTERS, type FieldVisitFilter, type FieldVisitListResponse } from "@/features/field-visits/types";

// Lists visits inside the caller's scope (Admin all, Manager / Agency owner their cases, a field agent only their own) with a filter, a search by agreement no.,
// customer, area, pin or mobile, and paging. `counts` fills the filter toggle and follows the search but not the filter.
// A field agent never sees "unassigned" (their own visits are always assigned).
export const GET = async (req: Request) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "FIELD_AGENT"]);
  if ("error" in auth) return auth.error;

  const sp = new URL(req.url).searchParams;
  const filterParam = sp.get("filter") ?? "active";
  const filter = (FIELD_VISIT_FILTERS as readonly string[]).includes(filterParam) ? (filterParam as FieldVisitFilter) : "active";
  const q = sp.get("q")?.trim();
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(sp.get("pageSize") ?? "10", 10) || 10));
  const today = toDbDate(todayIst());

  const base: Prisma.FieldVisitWhereInput = {
    AND: [
      fieldVisitScopeWhere(auth.user),
      q
        ? {
            OR: [
              { loan: { agreementNo: { contains: q } } },
              { loan: { customer: { name: { contains: q } } } },
              { loan: { customer: { area: { contains: q } } } },
              { loan: { customer: { pin: { contains: q } } } },
              { loan: { customer: { mobilePrimary: { contains: q } } } },
            ],
          }
        : {},
    ],
  };
  const where: Prisma.FieldVisitWhereInput = { AND: [base, fieldVisitFilterWhere(filter, today)] };

  const [rows, total, ...countValues] = await Promise.all([
    prisma.fieldVisit.findMany({
      where,
      select: fieldVisitSelect,
      // Open work first by due day; finished visits newest first.
      orderBy: filter === "done" ? [{ visitedAt: "desc" }, { id: "asc" }] : [{ dueOn: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.fieldVisit.count({ where }),
    ...FIELD_VISIT_FILTERS.map((f) => prisma.fieldVisit.count({ where: { AND: [base, fieldVisitFilterWhere(f, today)] } })),
  ]);
  const counts = Object.fromEntries(FIELD_VISIT_FILTERS.map((f, i) => [f, countValues[i]])) as Record<FieldVisitFilter, number>;

  const body: FieldVisitListResponse = { items: rows.map(toFieldVisitItem), total, page, pageSize, counts };
  return NextResponse.json(body);
};

// Sends a case to the field. Admin, Manager and Agency owner only, on a case inside their scope. A loan has at most one active visit: if one exists it is
// returned as it is (200), never a second one. Disputed, closed and do-not-contact cases are refused (409).
export const POST = async (req: Request) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER"]);
  if ("error" in auth) return auth.error;

  const parsed = createFieldVisitSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid visit" }, { status: 400 });
  const { loanId, fieldAgentId, dueOn } = parsed.data;

  const loan = await prisma.loan.findFirst({
    where: { AND: [{ id: loanId }, loanScopeWhere(auth.user)] },
    select: { id: true, status: true, escalatedAt: true, customer: { select: { doNotCall: true } } },
  });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });

  const blocked = visitBlockReason({ loanStatus: loan.status, escalatedAt: loan.escalatedAt, doNotCall: loan.customer.doNotCall });
  if (blocked) return NextResponse.json({ error: blocked }, { status: 409 });

  const existing = await prisma.fieldVisit.findUnique({ where: { activeLoanId: loanId }, select: fieldVisitSelect });
  if (existing) return NextResponse.json({ visit: toFieldVisitItem(existing), created: false });

  if (fieldAgentId) {
    const agent = await prisma.user.findFirst({ where: { id: fieldAgentId, role: "FIELD_AGENT", status: "ACTIVE" }, select: { id: true } });
    if (!agent) return NextResponse.json({ error: "Field agent not found" }, { status: 400 });
  }

  const today = todayIst();
  const day = dueOn ?? today;
  if (day < today) return NextResponse.json({ error: "The due date cannot be in the past" }, { status: 400 });

  const created = await prisma.$transaction(async (tx) => {
    const visit = await tx.fieldVisit.create({
      data: {
        loanId,
        activeLoanId: loanId,
        fieldAgentId: fieldAgentId ?? null,
        source: "MANUAL",
        status: fieldAgentId ? "ASSIGNED" : "OPEN",
        assignedAt: fieldAgentId ? new Date() : null,
        dueOn: toDbDate(day),
        createdById: auth.user.id,
      },
      select: fieldVisitSelect,
    });
    await tx.loan.update({ where: { id: loanId }, data: { fieldVisitFlag: true } });
    if (fieldAgentId) await notify(tx, [{ userId: fieldAgentId, type: "FIELD_VISIT_ASSIGNED", loanId, day: today }]);
    return visit;
  });
  await logAudit(auth.user.id, "field-visit.create", "FieldVisit", created.id, { loanId, fieldAgentId: fieldAgentId ?? null });
  return NextResponse.json({ visit: toFieldVisitItem(created), created: true }, { status: 201 });
};
