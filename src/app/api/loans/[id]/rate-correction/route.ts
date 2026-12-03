import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rateCorrectionSchema } from "@/features/rate-corrections/schemas";
import type { RateLoan } from "@/features/rate-corrections/types";

// The loan's current ROI and EMI, to show before correcting them. Admin only.
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const l = await prisma.loan.findUnique({
    where: { id },
    select: { id: true, agreementNo: true, status: true, roi: true, emiAmount: true, rateCorrectedAt: true, customer: { select: { name: true } } },
  });
  if (!l) return NextResponse.json({ error: "Loan not found" }, { status: 404 });
  const loan: RateLoan = {
    id: l.id,
    agreementNo: l.agreementNo,
    customerName: l.customer.name,
    status: l.status,
    roi: l.roi?.toNumber() ?? null,
    emiAmount: l.emiAmount?.toNumber() ?? null,
    rateCorrectedAt: l.rateCorrectedAt?.toISOString() ?? null,
  };
  return NextResponse.json({ loan });
};

// Corrects a loan's ROI and / or EMI amount. Each changed value is saved with the old value and the reason as a history row, the loan is marked as
// corrected (so the LMS sync and imports stop overwriting its EMI / ROI), and the change is audited. A closed loan can't be corrected. Admin only.
export const POST = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = rateCorrectionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid correction" }, { status: 400 });
  const { roi, emiAmount, reason } = parsed.data;

  const loan = await prisma.loan.findUnique({ where: { id }, select: { status: true, roi: true, emiAmount: true } });
  if (!loan) return NextResponse.json({ error: "Loan not found" }, { status: 404 });
  if (loan.status === "CLOSED") return NextResponse.json({ error: "This loan is closed" }, { status: 409 });

  // Only the values that really change are written and recorded.
  const changes = [
    ...(roi !== undefined && roi !== loan.roi?.toNumber() ? [{ field: "roi", from: loan.roi?.toNumber() ?? null, to: roi }] : []),
    ...(emiAmount !== undefined && emiAmount !== loan.emiAmount?.toNumber() ? [{ field: "emiAmount", from: loan.emiAmount?.toNumber() ?? null, to: emiAmount }] : []),
  ];
  if (changes.length === 0) return NextResponse.json({ error: "The new values are the same as the current ones" }, { status: 400 });

  await prisma.$transaction(async (tx) => {
    await tx.loan.update({
      where: { id },
      data: { ...(changes.some((c) => c.field === "roi") ? { roi } : {}), ...(changes.some((c) => c.field === "emiAmount") ? { emiAmount } : {}), rateCorrectedAt: new Date() },
    });
    await tx.loanCorrection.createMany({ data: changes.map((c) => ({ loanId: id, field: c.field, fromValue: c.from, toValue: c.to, reason, byId: auth.user.id })) });
  });
  await logAudit(auth.user.id, "loan.rate.correct", "Loan", id, { changes, reason });
  return NextResponse.json({ ok: true, changed: changes.length });
};
