import { toDbDate, todayIst } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

/**
 * The expiry job: an APPROVED settlement whose deadline (`validTill`) has passed without payment becomes EXPIRED, so the agent can
 * raise a new offer. Offers without a deadline are left alone. Safe to run twice: the second run matches nothing. Not audited, because
 * `logAudit` needs a signed-in user and this runs from the scheduler. Used by POST /api/notifications/generate and scripts/generate-notifications.ts.
 * @param day Indian calendar day "yyyy-MM-dd" (default today). A deadline equal to `day` is still open.
 */
export const expireSettlements = async (day: string = todayIst()) => {
  const { count } = await prisma.settlement.updateMany({
    where: { status: "APPROVED", validTill: { lt: toDbDate(day) } },
    data: { status: "EXPIRED" },
  });
  return { day, expired: count };
};
