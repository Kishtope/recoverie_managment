import type { Role } from "@/generated/prisma/client";
import { fromDbDate, todayIst } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { getSetting } from "@/lib/settings";
import { approvalBlock, canDecideSettlement, daysLeft, defaultValidTill, isOfferExpired, managerLimitFor, settlementPaid, settlementShortBy, waiverPct } from "@/lib/settlement";
import type { SettlementItem } from "@/features/settlements/types";

// The parts of a loaded case the settlement block needs (kept narrow so the route's big query does not have to change).
type CaseForSettlements = {
  id: string;
  customerId: string;
  dpd: number | null;
  status: "ACTIVE" | "CLOSED";
  escalatedAt: Date | null;
  customer: { doNotCall: boolean };
  payments: { amount: { toNumber: () => number }; paidOn: Date }[];
};

// Everything the case page needs about settlements: the customer's offers across all their loans (each marked with its agreement), what the
// signed-in user may do with each, whether a new request can be raised and why not. `canAddOutcome` = the user owns this case as a worker.
export const loadSettlementDetail = async (l: CaseForSettlements, user: { role: Role }, canAddOutcome: boolean, today: string) => {
  const customerOffers = await prisma.settlement.findMany({
    where: { loan: { customerId: l.customerId } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 20,
    include: { loan: { select: { agreementNo: true } } },
  });
  // Names of who asked / decided.
  const people = await prisma.user.findMany({ where: { id: { in: customerOffers.flatMap((s) => [s.requestedById, s.decidedById ?? ""]).filter(Boolean) } }, select: { id: true, name: true } });
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  // The Manager limit for this case's DPD bucket (general limit when the Admin set none), and whether compliance stops an approval.
  const managerLimit = managerLimitFor(l.dpd, await getSetting("settlement.managerLimitPct"), await getSetting("settlement.dpdLimits"));
  const blockedReason = approvalBlock(l.escalatedAt, l.customer.doNotCall);
  const validityDays = await getSetting("settlement.validityDays");
  // A not-yet-expired approved offer keeps the case closed to new requests (an approved offer without a deadline never lapses).
  const liveApproved = customerOffers.some((s) => s.loanId === l.id && s.status === "APPROVED" && !isOfferExpired(fromDbDate(s.validTill), today));
  // The case's payments as plain amounts and days, for working out how much of each offer has been paid.
  const paymentAmounts = l.payments.map((p) => ({ amount: p.amount.toNumber(), paidOn: fromDbDate(p.paidOn) as string }));
  const settlements: SettlementItem[] = customerOffers.map((s) => {
    const thisCase = s.loanId === l.id;
    const waiver = s.waiverAmount.toNumber();
    const pct = waiverPct(waiver + s.requestedAmount.toNumber(), waiver);
    // Only an offer on this case can be decided or acted on from here.
    const pending = thisCase && s.status === "PENDING";
    const validTill = fromDbDate(s.validTill);
    // Received so far counts only payments inside the offer's window; shown while it is open or just lapsed.
    const paid = thisCase && (s.status === "APPROVED" || s.status === "EXPIRED") && s.decidedAt ? settlementPaid(paymentAmounts, { approvedOn: todayIst(s.decidedAt), validTill }) : null;
    return {
      id: s.id, agreementNo: s.loan.agreementNo, thisCase, requestedAmount: s.requestedAmount.toNumber(), waiverAmount: waiver, waiverPct: pct, remarks: s.remarks, status: s.status,
      requestedBy: nameOf.get(s.requestedById) ?? null, decidedBy: s.decidedById ? (nameOf.get(s.decidedById) ?? null) : null,
      decidedAt: s.decidedAt?.toISOString() ?? null, decisionNote: s.decisionNote, createdAt: s.createdAt.toISOString(),
      validTill, daysLeft: s.status === "APPROVED" ? daysLeft(validTill, today) : null, defaultValidTill: pending ? defaultValidTill(today, validityDays) : null,
      paidAmount: paid, shortBy: paid === null ? null : settlementShortBy(s.requestedAmount.toNumber(), paid), completedAt: fromDbDate(s.completedAt), recoveredAmount: s.recoveredAmount?.toNumber() ?? null,
      approveBlockedReason: pending ? blockedReason : null,
      canApprove: pending && !blockedReason && canDecideSettlement(user.role, pct, managerLimit),
      canReject: pending && (user.role === "ADMIN" || user.role === "MANAGER"),
    };
  });
  const hasPending = settlements.some((s) => s.thisCase && s.status === "PENDING");
  const requestBlock = l.escalatedAt
    ? "This case is in dispute. Settlements are paused until a manager resolves it"
    : l.customer.doNotCall
      ? "This customer is marked do-not-call, so a settlement cannot be offered"
      : liveApproved
        ? "An approved settlement is still open on this case"
        : hasPending
          ? "A settlement request is already waiting for a decision"
          : l.status === "CLOSED"
            ? "This loan is closed"
            : null;
  return {
    settlements,
    // True once a settlement on this case is COMPLETED; the loan's own status is left to the LMS sync.
    settled: settlements.some((s) => s.thisCase && s.status === "COMPLETED"),
    // Why the Request button is disabled (the card shows it); null when the user may ask, or may not ask at all.
    settlementRequestBlock: canAddOutcome ? requestBlock : null,
    canRequestSettlement: canAddOutcome && !l.escalatedAt && !l.customer.doNotCall && !liveApproved && !hasPending,
  };
};
