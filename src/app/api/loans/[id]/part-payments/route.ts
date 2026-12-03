import { NextResponse } from "next/server";
import { requireUser, loanScopeWhere, ownCaseWhere } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { isWorkerRole } from "@/lib/constants";
import { toDbDate, todayIst } from "@/lib/dates";
import { completeCovered, partPaymentSelect, toPartPaymentItem } from "@/lib/part-payment";
import { prisma } from "@/lib/prisma";
import { makeReceiptNo } from "@/lib/receipt";
import { createPartPaymentSchema } from "@/features/part-payments/schemas";

// Records that the customer agreed to pay part of the overdue now and the rest later (no waiver). Same who-may-act rule as recording a payment: a worker only
// on a case allocated to them, Admin / Manager / Agency owner on any case in their scope. Only one open plan per loan. If "paid now" is given it is saved as a
// normal manual payment (with a receipt) in the same transaction, so the money shows up everywhere payments do.
export const POST = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = createPartPaymentSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { agreedAmount, paidNow, mode, nextPaymentOn, remarks } = parsed.data;

  const today = todayIst();
  if (nextPaymentOn < today) return NextResponse.json({ error: "The next payment date cannot be in the past" }, { status: 400 });

  const scope = isWorkerRole(auth.user.role) ? ownCaseWhere(auth.user.id) : loanScopeWhere(auth.user);
  const loan = await prisma.loan.findFirst({ where: { AND: [{ id }, scope] }, select: { id: true, status: true } });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  if (loan.status === "CLOSED") return NextResponse.json({ error: "This loan is closed" }, { status: 409 });

  // Bring any plan that payments have already covered up to date before checking for an open one.
  const existing = await prisma.partPayment.findMany({ where: { loanId: id, status: "ACTIVE" }, select: partPaymentSelect });
  await completeCovered(existing);
  if (existing.some((p) => p.status === "ACTIVE")) return NextResponse.json({ error: "This case already has an open part-payment plan. Cancel it first." }, { status: 409 });

  const created = await prisma.$transaction(async (tx) => {
    let receiptNo: string | null = null;
    if (paidNow && paidNow > 0) {
      receiptNo = makeReceiptNo(today);
      await tx.payment.create({
        data: { loanId: id, amount: paidNow, paidOn: toDbDate(today), mode, receiptNo, source: "MANUAL", collectedById: auth.user.id, dedupeKey: `manual|${receiptNo}` },
      });
    }
    const row = await tx.partPayment.create({
      data: { loanId: id, createdById: auth.user.id, agreedAmount, startedOn: toDbDate(today), nextPaymentOn: toDbDate(nextPaymentOn), remarks: remarks || null },
      select: partPaymentSelect,
    });
    return { row, receiptNo };
  });
  await logAudit(auth.user.id, "part_payment.create", "PartPayment", created.row.id, { loanId: id, agreedAmount, paidNow: paidNow ?? 0, nextPaymentOn, receiptNo: created.receiptNo });

  return NextResponse.json({ partPayment: toPartPaymentItem(created.row, paidNow ?? 0, today) }, { status: 201 });
};
