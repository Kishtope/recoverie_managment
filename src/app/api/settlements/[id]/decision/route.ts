import { NextResponse } from "next/server";
import { requireUser, loanScopeWhere } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { getSetting } from "@/lib/settings";
import { SETTLEMENT_MAX_VALIDITY_DAYS } from "@/lib/constants";
import { toDbDate, todayIst } from "@/lib/dates";
import { canDecideSettlement, validTillError, waiverPct } from "@/lib/settlement";
import { decideSettlementSchema } from "@/features/settlements/schemas";

// Approves or rejects a pending settlement. Admin or Manager, for cases in their scope. A Manager may approve only a waiver within the
// Admin's limit (Settings), anything bigger needs an Admin; rejecting is always allowed. Approving also sets the payment deadline (validTill). Decided once: a second decision is a 409.
export const POST = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = decideSettlementSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { decision, note, validTill } = parsed.data;
  // An approval must carry a sensible deadline; checked here because the UI picker is not a guarantee.
  if (decision === "APPROVED") {
    const deadlineError = validTillError(validTill, todayIst(), SETTLEMENT_MAX_VALIDITY_DAYS);
    if (deadlineError) return NextResponse.json({ error: deadlineError }, { status: 400 });
  }

  const s = await prisma.settlement.findFirst({
    where: { id, loan: loanScopeWhere(auth.user) },
    select: { status: true, waiverAmount: true, requestedAmount: true, loanId: true },
  });
  if (!s) return NextResponse.json({ error: "Settlement not found" }, { status: 404 });
  if (s.status !== "PENDING") return NextResponse.json({ error: "This request was already decided" }, { status: 409 });

  if (decision === "APPROVED") {
    const waiver = s.waiverAmount.toNumber();
    const pct = waiverPct(waiver + s.requestedAmount.toNumber(), waiver);
    const limit = await getSetting("settlement.managerLimitPct");
    if (!canDecideSettlement(auth.user.role, pct, limit)) {
      return NextResponse.json({ error: `This waives ${pct}% of the overdue amount. Managers can approve up to ${limit}%, so an Admin has to approve it` }, { status: 403 });
    }
  }

  // Conditional update: if two people decide at once only the first one changes the row.
  const done = await prisma.settlement.updateMany({
    where: { id, status: "PENDING" },
    data: { status: decision, decidedById: auth.user.id, decidedAt: new Date(), decisionNote: note || null, validTill: decision === "APPROVED" && validTill ? toDbDate(validTill) : null },
  });
  if (done.count === 0) return NextResponse.json({ error: "This request was already decided" }, { status: 409 });

  await logAudit(auth.user.id, decision === "APPROVED" ? "settlement.approve" : "settlement.reject", "Settlement", id, { loanId: s.loanId, validTill: validTill ?? null });
  return NextResponse.json({ ok: true });
};
