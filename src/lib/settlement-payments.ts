import { logAudit } from "@/lib/audit";
import { fromDbDate, toDbDate, todayIst } from "@/lib/dates";
import { chunk } from "@/lib/imports/shared";
import { prisma } from "@/lib/prisma";
import { settlementCovered, settlementPaid } from "@/lib/settlement";

/**
 * Completes every settlement on the given loans that the customer's payments now cover. Looks at APPROVED offers and at EXPIRED ones
 * that had a deadline (a payment dated in time can reach us after the offer lapsed, because the hub file arrives late). Idempotent and
 * race-safe: the update only touches rows still APPROVED / EXPIRED, so a second run, or two at once, completes nothing twice.
 * @param userId Who to credit in the audit log; leave out when run by the scheduler (logAudit needs a signed-in user).
 */
export const completeSettlementsFor = async (loanIds: string[], { today = todayIst(), userId }: { today?: string; userId?: string } = {}) => {
  const ids = [...new Set(loanIds)];
  let completed = 0;
  for (const part of chunk(ids, 1000)) {
    const offers = await prisma.settlement.findMany({
      where: { loanId: { in: part }, OR: [{ status: "APPROVED" }, { status: "EXPIRED", validTill: { not: null } }] },
      select: { id: true, loanId: true, requestedAmount: true, decidedAt: true, validTill: true },
    });
    if (!offers.length) continue;

    // Only payments from the earliest approval day on can matter.
    const since = offers.map((o) => todayIst(o.decidedAt ?? new Date())).sort()[0];
    const payments = await prisma.payment.findMany({
      where: { loanId: { in: [...new Set(offers.map((o) => o.loanId))] }, paidOn: { gte: toDbDate(since) } },
      select: { loanId: true, amount: true, paidOn: true },
    });

    const covered = offers.filter((o) => {
      const mine = payments.filter((p) => p.loanId === o.loanId).map((p) => ({ amount: p.amount.toNumber(), paidOn: fromDbDate(p.paidOn) as string }));
      const paid = settlementPaid(mine, { approvedOn: todayIst(o.decidedAt ?? new Date()), validTill: fromDbDate(o.validTill) });
      return settlementCovered(o.requestedAmount.toNumber(), paid);
    });
    if (!covered.length) continue;

    const done = await prisma.settlement.updateMany({
      where: { id: { in: covered.map((o) => o.id) }, status: { in: ["APPROVED", "EXPIRED"] } },
      data: { status: "COMPLETED", completedAt: toDbDate(today) },
    });
    completed += done.count;
    if (userId && done.count) for (const o of covered) await logAudit(userId, "settlement.complete", "Settlement", o.id, { loanId: o.loanId });
  }
  return { completed };
};
