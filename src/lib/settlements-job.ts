import { logAudit, SYSTEM_ACTOR } from "@/lib/audit";
import { toDbDate, todayIst } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { completeSettlementsFor } from "@/lib/settlement-payments";

/**
 * The expiry job: an APPROVED settlement whose deadline (`validTill`) has passed without payment becomes EXPIRED, so the agent can
 * raise a new offer. Offers without a deadline are left alone. Safe to run twice: the second run matches nothing. Each expiry is audited as the
 * system actor, since nobody is signed in. Used by POST /api/notifications/generate and scripts/generate-notifications.ts.
 * @param day Indian calendar day "yyyy-MM-dd" (default today). A deadline equal to `day` is still open.
 */
export const expireSettlements = async (day: string = todayIst()) => {
  const due = await prisma.settlement.findMany({ where: { status: "APPROVED", validTill: { lt: toDbDate(day) } }, select: { id: true, loanId: true } });
  if (!due.length) return { day, expired: 0 };
  // Only rows still APPROVED are changed, so a payment that completed one in between is left alone.
  const { count } = await prisma.settlement.updateMany({ where: { id: { in: due.map((d) => d.id) }, status: "APPROVED" }, data: { status: "EXPIRED" } });
  for (const d of due) await logAudit(SYSTEM_ACTOR, "settlement.expire", "Settlement", d.id, { loanId: d.loanId, day });
  return { day, expired: count };
};

/**
 * The morning reconciliation: completes approved settlements the customer's payments already cover. Runs before `expireSettlements`, so an
 * offer paid in full on its last day is completed rather than expired. Repairs any completion an import or manual payment missed.
 */
export const reconcileOpenSettlements = async (day: string = todayIst()) => {
  const open = await prisma.settlement.findMany({ where: { status: "APPROVED" }, select: { loanId: true } });
  return completeSettlementsFor(open.map((o) => o.loanId), { today: day });
};
