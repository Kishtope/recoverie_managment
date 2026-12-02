import { addDays, toDbDate, todayIst } from "@/lib/dates";
import { notify } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

/**
 * Tells the agent who asked for a settlement what happened to it. Never throws: the decision / payment it announces is already saved, so a
 * failed notification must not turn that into an error (the bell is a convenience, the record is in the settlement itself).
 * @param type What happened.
 * @param day Indian calendar day, part of the dedupe key.
 */
export const notifySettlementEvent = async (
  type: "SETTLEMENT_APPROVED" | "SETTLEMENT_REJECTED" | "SETTLEMENT_COMPLETED",
  settlement: { loanId: string; requestedById: string | null | undefined },
  day: string = todayIst(),
) => {
  if (!settlement.requestedById) return 0;
  try {
    return await notify(prisma, [{ userId: settlement.requestedById, type, loanId: settlement.loanId, day }]);
  } catch (error) {
    console.error("Settlement notification failed", error);
    return 0;
  }
};

/**
 * The morning warning: approved offers whose deadline is two days away tell the agent who asked, so they can chase the customer.
 * Only exactly two days ahead, so each offer warns once; safe to run twice in a day (the dedupe key).
 */
export const notifyExpiringSettlements = async (day: string = todayIst()) => {
  const offers = await prisma.settlement.findMany({
    where: { status: "APPROVED", validTill: toDbDate(addDays(day, 2)) },
    select: { loanId: true, requestedById: true },
  });
  const created = await notify(prisma, offers.map((o) => ({ userId: o.requestedById, type: "SETTLEMENT_EXPIRING" as const, loanId: o.loanId, day })));
  return { expiring: offers.length, created };
};
