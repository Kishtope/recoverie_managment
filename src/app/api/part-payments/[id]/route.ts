import { NextResponse } from "next/server";
import { requireUser, loanScopeWhere, ownCaseWhere } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { isWorkerRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { updatePartPaymentSchema } from "@/features/part-payments/schemas";

// Cancels an open part-payment plan (the customer backed out, or it was entered by mistake). Money already received stays as ordinary payments. Same who-may-act
// rule as creating one. A plan that is already completed or cancelled cannot be cancelled again (409).
export const PATCH = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = updatePartPaymentSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const scope = isWorkerRole(auth.user.role) ? ownCaseWhere(auth.user.id) : loanScopeWhere(auth.user);
  const row = await prisma.partPayment.findFirst({ where: { id, loan: scope }, select: { id: true, loanId: true, status: true } });
  if (!row) return NextResponse.json({ error: "Part-payment plan not found" }, { status: 404 });
  if (row.status !== "ACTIVE") return NextResponse.json({ error: "This plan is already closed" }, { status: 409 });

  // Compare-and-set: if the plan completed (or was cancelled) since we read it, nothing changes and the caller gets a 409.
  const closed = await prisma.partPayment.updateMany({ where: { id, status: "ACTIVE" }, data: { status: "CANCELLED", closedAt: new Date() } });
  if (closed.count === 0) return NextResponse.json({ error: "This plan is already closed" }, { status: 409 });
  await logAudit(auth.user.id, "part_payment.cancel", "PartPayment", id, { loanId: row.loanId });
  return NextResponse.json({ ok: true });
};
