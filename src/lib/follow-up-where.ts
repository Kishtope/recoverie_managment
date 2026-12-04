import type { Prisma } from "@/generated/prisma/client";
import { addDays, istDayStart, toDbDate } from "@/lib/dates";

// "part-payment" lists part-payment plans from its own API (no loans filter). The voice tabs left the page (it splits by party now) but the API still accepts "customer-voice" / "retailer-voice".
export const FOLLOW_UP_TABS = ["new", "today", "post", "closed", "part-payment"] as const;
export type FollowUpTab = (typeof FOLLOW_UP_TABS)[number];

// Prisma `where` for cases not yet called on the Indian day `today` ("yyyy-MM-dd"): never called, or last called before today started.
// A case actioned today leaves Today (it shows in Post) and comes back on a later day when its date is due. Shared by the Today tab and the dashboard count.
export const notCalledTodayWhere = (today: string): Prisma.LoanWhereInput => ({
  OR: [{ lastContactedAt: null }, { lastContactedAt: { lt: istDayStart(today) } }],
});

// Prisma `where` for the tabs of the agent's Follow-ups page, relative to `today` ("yyyy-MM-dd"):
// new = active cases nobody has contacted yet (even if a follow-up date is set); today = active, due today or earlier, and not called today (still to be called);
// post = active, already called, and the next follow-up is still ahead, not set, or the case was called today; closed = closed loans; customer-voice / retailer-voice = active cases
// whose latest voice note came from the customer / the retailer. Unknown values (and part-payment, which has its own API) add no condition.
export const followUpTabWhere = (tab: string | null | undefined, today: string): Prisma.LoanWhereInput => {
  const t = toDbDate(today);
  switch (tab) {
    case "new":
      // Never called, whatever its follow-up date (a scheduled date must not hide an uncalled case from every tab).
      return { status: "ACTIVE", lastContactedAt: null };
    case "today":
      return { status: "ACTIVE", nextFollowUpOn: { lte: t }, ...notCalledTodayWhere(today) };
    case "post":
      return { status: "ACTIVE", lastContactedAt: { not: null }, OR: [{ nextFollowUpOn: null }, { nextFollowUpOn: { gt: t } }, { lastContactedAt: { gte: istDayStart(today) } }] };
    case "closed":
      return { status: "CLOSED" };
    case "customer-voice":
      return { status: "ACTIVE", lastVoiceSource: "CUSTOMER" };
    case "retailer-voice":
      return { status: "ACTIVE", lastVoiceSource: "RETAILER" };
    default:
      return {};
  }
};

// Prisma `where` for the Follow-ups party split: "customer" = our own (caller) customers with no retailer, "retailer" = customers held by a retailer.
// Anything else adds no condition. Shared by the loans list and the part-payment plans list so both tabs split the same way.
export const partyWhere = (party: string | null | undefined): Prisma.LoanWhereInput =>
  party === "customer" ? { customer: { retailerId: null } } : party === "retailer" ? { customer: { retailerId: { not: null } } } : {};

// True for the two voice tabs, which list the newest voice note first instead of the follow-up order.
export const isVoiceTab = (tab: string | null | undefined) => tab === "customer-voice" || tab === "retailer-voice";

// Prisma `where` for the Cases page tabs, relative to `today` (IST, "yyyy-MM-dd"). A case moves between tabs by its follow-up date alone:
// today = open, follow-up due today or earlier or not set yet (not yet actioned); followup = open, follow-up date after today; closed = closed loans.
// "all" / unknown add no condition. Closed loans never match today or followup.
export const casesTabWhere = (stage: string | null | undefined, today: string): Prisma.LoanWhereInput => {
  const t = toDbDate(today);
  switch (stage) {
    case "today":
      // A case nobody has scheduled yet (no follow-up date) is work for today, so fresh synced cases are not invisible in every tab.
      return { status: "ACTIVE", OR: [{ nextFollowUpOn: null }, { nextFollowUpOn: { lte: t } }] };
    case "followup":
      return { status: "ACTIVE", nextFollowUpOn: { gt: t } };
    case "closed":
      return { status: "CLOSED" };
    default:
      return {};
  }
};

// Prisma `where` on Loan.nextFollowUpOn for a follow-up filter ("today", "overdue", ...), relative to `today` ("yyyy-MM-dd").
// Unknown / "all" values add no condition. Shared by the cases list and the agent dashboard so their numbers always agree.
export const followUpWhere = (kind: string | null | undefined, today: string): Prisma.LoanWhereInput => {
  const t = toDbDate(today);
  switch (kind) {
    case "today":
      return { nextFollowUpOn: t };
    case "overdue":
      return { nextFollowUpOn: { lt: t } };
    case "upcoming":
      return { nextFollowUpOn: { gt: t } };
    case "next7":
      return { nextFollowUpOn: { gt: t, lte: toDbDate(addDays(today, 7)) } };
    case "none":
      return { nextFollowUpOn: null };
    default:
      return {};
  }
};
