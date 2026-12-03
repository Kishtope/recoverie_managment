import type { Prisma } from "@/generated/prisma/client";

// A loan is "settled" once one of its settlements is COMPLETED (the customer paid the agreed amount). The loan's own status is NOT changed:
// the hub's Loans import owns it and would undo the change, so "settled" is read from the settlement instead.
export const SETTLED_WHERE = { settlements: { some: { status: "COMPLETED" } } } satisfies Prisma.LoanWhereInput;

// The opposite: loans still being worked. Add this next to `status: "ACTIVE"` wherever a settled case should drop out of the open work.
export const NOT_SETTLED_WHERE = { settlements: { none: { status: "COMPLETED" } } } satisfies Prisma.LoanWhereInput;

// Follow-ups tabs and Cases stages that list open work; a settled case leaves them (it is not closed in our data, see above). "closed" and the part-payment tab are left alone.
const OPEN_TABS = ["new", "today", "post", "customer-voice", "retailer-voice"];
const OPEN_STAGES = ["today", "followup"];

// The extra condition a loans list needs for its tab / stage: settled cases drop out of open work, nothing else changes.
export const settledScopeWhere = (tab: string | null | undefined, stage: string | null | undefined): Prisma.LoanWhereInput =>
  (tab && OPEN_TABS.includes(tab)) || (stage && OPEN_STAGES.includes(stage)) ? NOT_SETTLED_WHERE : {};
