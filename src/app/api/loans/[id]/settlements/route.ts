import { NextResponse } from "next/server";
import { requireUser, ownCaseWhere } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { fromDbDate, todayIst } from "@/lib/dates";
import { isOfferExpired, settlementOfferError, waiverFor } from "@/lib/settlement";
import { requestSettlementSchema } from "@/features/settlements/schemas";

// An agent or recruiter asks for a one-time settlement on a case allocated to them: the customer pays `requestedAmount`, the rest of the
// overdue is waived. One open request per case at a time. A Manager or Admin decides it (see /api/settlements/[id]/decision).
export const POST = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = requestSettlementSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { requestedAmount, remarks } = parsed.data;

  const loan = await prisma.loan.findFirst({
    where: { AND: [{ id }, ownCaseWhere(auth.user.id)] },
    select: { status: true, overdueAmount: true, escalatedAt: true, customer: { select: { doNotCall: true } }, settlements: { where: { status: { in: ["PENDING", "APPROVED"] } }, select: { status: true, validTill: true } } },
  });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  if (loan.status === "CLOSED") return NextResponse.json({ error: "This loan is closed" }, { status: 409 });
  if (loan.escalatedAt) {
    await logAudit(auth.user.id, "settlement.request_blocked", "Loan", id, { reason: "dispute" });
    return NextResponse.json({ error: "This case is in dispute. Settlements are paused until a manager resolves it" }, { status: 409 });
  }
  // Compliance: a customer who asked not to be contacted gets no offer (the offer itself is a contact).
  if (loan.customer.doNotCall) {
    await logAudit(auth.user.id, "settlement.request_blocked", "Loan", id, { reason: "do-not-call" });
    return NextResponse.json({ error: "This customer is marked do-not-call. A settlement cannot be offered" }, { status: 409 });
  }
  if (loan.settlements.some((s) => s.status === "PENDING")) return NextResponse.json({ error: "A settlement request is already waiting for a decision" }, { status: 409 });
  // An approved offer blocks a new one until it expires (an offer without a deadline never does).
  const today = todayIst();
  if (loan.settlements.some((s) => !isOfferExpired(fromDbDate(s.validTill), today))) return NextResponse.json({ error: "An approved settlement is still open on this case" }, { status: 409 });

  const overdue = loan.overdueAmount?.toNumber() ?? null;
  const offerError = settlementOfferError(overdue, requestedAmount);
  if (offerError) return NextResponse.json({ error: offerError }, { status: 400 });

  const settlement = await prisma.settlement.create({
    data: { loanId: id, requestedById: auth.user.id, requestedAmount, waiverAmount: waiverFor(overdue as number, requestedAmount), remarks: remarks || null },
    select: { id: true },
  });
  await logAudit(auth.user.id, "settlement.request", "Settlement", settlement.id, { loanId: id, requestedAmount, overdue });
  return NextResponse.json({ id: settlement.id }, { status: 201 });
};
