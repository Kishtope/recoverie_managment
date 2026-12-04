import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { fieldVisitScopeWhere, requireUser, userScopeWhere } from "@/lib/auth";
import { addDays, toDbDate, todayIst } from "@/lib/dates";
import { fieldWindowMessage, isWithinFieldWindow } from "@/lib/field-visit";
import { fieldVisitSelect, toFieldVisitItem } from "@/lib/field-visit-item";
import { notify } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { makeReceiptNo } from "@/lib/receipt";
import { FIELD_VISIT_OUTCOME_LABELS } from "@/features/field-visits/types";
import { updateFieldVisitSchema } from "@/features/field-visits/schemas";

const ACTIVE = ["OPEN", "ASSIGNED", "CHECKED_IN"] as const;

// One visit the caller may reach (outside their scope is a 404 so its existence is not leaked).
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "FIELD_AGENT"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const visit = await prisma.fieldVisit.findFirst({ where: { AND: [{ id }, fieldVisitScopeWhere(auth.user)] }, select: fieldVisitSelect });
  if (!visit) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
  return NextResponse.json({ visit: toFieldVisitItem(visit) });
};

// Changes one visit, one action per request:
//  - assign / cancel: Admin, Manager, Agency owner (assign only while the visit is not checked in; the agent must be an active field agent in the caller's scope).
//  - check-in / outcome: only the field agent the visit is assigned to, and only inside the visit window (8 AM - 7 PM IST). Location is optional.
// Every status change is a compare-and-set on the current status, so two quick requests (a double tap, two managers) cannot both win.
// Recording an outcome is one transaction: the visit closes, money collected becomes a Payment with a receipt number, a Disposition keeps the history the callers
// already read, and the case's follow-up state is updated.
export const PATCH = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "FIELD_AGENT"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const { user } = auth;

  const parsed = updateFieldVisitSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const input = parsed.data;

  const visit = await prisma.fieldVisit.findFirst({
    where: { AND: [{ id }, fieldVisitScopeWhere(user)] },
    select: { id: true, loanId: true, status: true, fieldAgentId: true, loan: { select: { status: true, overdueAmount: true } } },
  });
  if (!visit) return NextResponse.json({ error: "Visit not found" }, { status: 404 });

  const isField = user.role === "FIELD_AGENT";
  const today = todayIst();
  const reload = () => prisma.fieldVisit.findUniqueOrThrow({ where: { id }, select: fieldVisitSelect });

  // ---- Supervisors: assign / cancel ----
  if (input.action === "assign" || input.action === "cancel") {
    if (isField) return NextResponse.json({ error: "You don't have access to this" }, { status: 403 });

    if (input.action === "cancel") {
      const done = await prisma.$transaction(async (tx) => {
        const res = await tx.fieldVisit.updateMany({ where: { id, status: { in: [...ACTIVE] } }, data: { status: "CANCELLED", activeLoanId: null } });
        if (res.count === 0) return false;
        // The case no longer waits for a field visit.
        await tx.loan.update({ where: { id: visit.loanId }, data: { fieldVisitFlag: false } });
        return true;
      });
      if (!done) return NextResponse.json({ error: "This visit is already finished" }, { status: 409 });
      await logAudit(user.id, "field-visit.cancel", "FieldVisit", id, { loanId: visit.loanId });
      return NextResponse.json({ visit: toFieldVisitItem(await reload()) });
    }

    if (input.dueOn && input.dueOn < today) return NextResponse.json({ error: "The due date cannot be in the past" }, { status: 400 });
    if (input.fieldAgentId) {
      const agent = await prisma.user.findFirst({ where: { AND: [{ id: input.fieldAgentId, role: "FIELD_AGENT", status: "ACTIVE" }, userScopeWhere(user)] }, select: { id: true } });
      if (!agent) return NextResponse.json({ error: "Field agent not found" }, { status: 400 });
    }
    const done = await prisma.$transaction(async (tx) => {
      const res = await tx.fieldVisit.updateMany({
        where: { id, status: { in: ["OPEN", "ASSIGNED"] } },
        data: {
          fieldAgentId: input.fieldAgentId,
          status: input.fieldAgentId ? "ASSIGNED" : "OPEN",
          assignedAt: input.fieldAgentId ? new Date() : null,
          ...(input.dueOn ? { dueOn: toDbDate(input.dueOn) } : {}),
        },
      });
      if (res.count === 0) return false;
      if (input.fieldAgentId && input.fieldAgentId !== visit.fieldAgentId) await notify(tx, [{ userId: input.fieldAgentId, type: "FIELD_VISIT_ASSIGNED", loanId: visit.loanId, day: today }]);
      return true;
    });
    if (!done) return NextResponse.json({ error: "This visit can no longer be reassigned" }, { status: 409 });
    await logAudit(user.id, "field-visit.assign", "FieldVisit", id, { loanId: visit.loanId, fieldAgentId: input.fieldAgentId });
    return NextResponse.json({ visit: toFieldVisitItem(await reload()) });
  }

  // ---- Field agent: check-in / outcome ----
  if (!isField || visit.fieldAgentId !== user.id) return NextResponse.json({ error: "You don't have access to this" }, { status: 403 });
  if (!isWithinFieldWindow()) return NextResponse.json({ error: fieldWindowMessage() }, { status: 403 });

  if (input.action === "check-in") {
    const res = await prisma.fieldVisit.updateMany({
      where: { id, status: "ASSIGNED" },
      data: { status: "CHECKED_IN", checkInAt: new Date(), lat: input.lat ?? null, lng: input.lng ?? null },
    });
    // A second tap on an already checked-in visit is not an error.
    if (res.count === 0 && visit.status !== "CHECKED_IN") return NextResponse.json({ error: "This visit is already finished" }, { status: 409 });
    return NextResponse.json({ visit: toFieldVisitItem(await reload()) });
  }

  // outcome
  const o = input.outcome;
  if (visit.loan.status === "CLOSED") return NextResponse.json({ error: "This loan is closed" }, { status: 409 });
  if (o.outcome === "PTP" && o.ptpDate && o.ptpDate < today) return NextResponse.json({ error: "The promised date cannot be in the past" }, { status: 400 });

  const now = new Date();
  const label = FIELD_VISIT_OUTCOME_LABELS[o.outcome];
  const isMoney = o.outcome === "PAID" || o.outcome === "PART_PAID";
  const receiptNo = isMoney ? makeReceiptNo(today) : null;
  const overdue = visit.loan.overdueAmount?.toNumber() ?? null;
  // The case's follow-up date after the visit: the promised day, or tomorrow when the customer could not be found so a caller reworks it.
  const nextDay = o.outcome === "PTP" ? o.ptpDate! : o.outcome === "CUSTOMER_NOT_FOUND" || o.outcome === "ADDRESS_WRONG" ? addDays(today, 1) : null;
  const dispositionOutcome = o.outcome === "CUSTOMER_NOT_FOUND" || o.outcome === "ADDRESS_WRONG" ? "OTHER" : o.outcome;

  const result = await prisma.$transaction(async (tx) => {
    const res = await tx.fieldVisit.updateMany({
      where: { id, status: { in: ["ASSIGNED", "CHECKED_IN"] } },
      data: {
        status: "COMPLETED",
        activeLoanId: null,
        outcome: o.outcome,
        visitedAt: now,
        collectedAmount: isMoney ? o.collectedAmount : null,
        paymentMode: isMoney ? o.paymentMode : null,
        ptpDate: o.outcome === "PTP" ? toDbDate(o.ptpDate!) : null,
        ptpAmount: o.outcome === "PTP" ? o.ptpAmount : null,
        remarks: o.remarks ?? null,
      },
    });
    if (res.count === 0) return { ok: false as const };

    if (isMoney) {
      const payment = await tx.payment.create({
        data: { loanId: visit.loanId, amount: o.collectedAmount!, paidOn: toDbDate(today), mode: o.paymentMode, receiptNo, source: "MANUAL", collectedById: user.id, dedupeKey: `manual|${receiptNo}` },
        select: { id: true },
      });
      await tx.fieldVisit.update({ where: { id }, data: { paymentId: payment.id } });
    }

    const disposition = await tx.disposition.create({
      data: {
        loanId: visit.loanId,
        agentId: user.id,
        outcome: dispositionOutcome,
        outcomeDetail: o.outcome === "REFUSED_DISPUTE" ? "DISPUTE" : null,
        paidAmount: isMoney ? o.collectedAmount : null,
        paymentDate: isMoney ? toDbDate(today) : null,
        transactionRef: receiptNo,
        remainingAmount: o.outcome === "PART_PAID" && overdue !== null ? Math.max(overdue - o.collectedAmount!, 0) : null,
        ptpDate: o.outcome === "PTP" ? toDbDate(o.ptpDate!) : null,
        ptpAmount: o.outcome === "PTP" ? o.ptpAmount : null,
        reason: o.outcome === "REFUSED_DISPUTE" ? (o.remarks ?? null) : null,
        nextFollowUpOn: nextDay ? toDbDate(nextDay) : null,
        remarks: `Field visit: ${label}${o.remarks ? ` - ${o.remarks}` : ""}`.slice(0, 2000),
      },
      select: { id: true },
    });
    if (o.outcome === "PTP") await tx.ptpInstalment.create({ data: { dispositionId: disposition.id, dueOn: toDbDate(o.ptpDate!), amount: o.ptpAmount!, sortOrder: 0 } });

    await tx.loan.update({
      where: { id: visit.loanId },
      data: {
        lastOutcome: dispositionOutcome,
        lastContactedAt: now,
        nextFollowUpOn: nextDay ? toDbDate(nextDay) : null,
        // The field visit has been done, so the streak and the flag start over.
        notReachableCount: 0,
        fieldVisitFlag: false,
        ...(o.outcome === "REFUSED_DISPUTE" ? { escalatedAt: now } : {}),
      },
    });
    // A refused / disputed case is escalated: the visit's creator-side manager (the field agent's manager) is told.
    if (o.outcome === "REFUSED_DISPUTE") {
      const boss = await tx.user.findUnique({ where: { id: user.id }, select: { reportsToId: true } });
      if (boss?.reportsToId) await notify(tx, [{ userId: boss.reportsToId, type: "ESCALATION", loanId: visit.loanId, day: today }]);
    }
    return { ok: true as const };
  });
  if (!result.ok) return NextResponse.json({ error: "This visit is already finished" }, { status: 409 });

  await logAudit(user.id, "field-visit.outcome", "FieldVisit", id, { loanId: visit.loanId, outcome: o.outcome, amount: isMoney ? o.collectedAmount : undefined, receiptNo: receiptNo ?? undefined });
  return NextResponse.json({ visit: toFieldVisitItem(await reload()) });
};
