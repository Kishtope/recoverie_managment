// Where a part-payment commitment stands today. "OVERDUE" is ACTIVE whose next payment date has passed with money still owed (worked out, never stored).
export type PartPaymentState = "ACTIVE" | "OVERDUE" | "COMPLETED" | "CANCELLED";

// One commitment with its progress; dates are "yyyy-MM-dd", amounts plain numbers. `paid` and `balance` are worked out from the loan's payments since `startedOn`.
export type PartPaymentItem = {
  id: string;
  loanId: string;
  agreedAmount: number;
  paid: number;
  balance: number;
  startedOn: string;
  nextPaymentOn: string;
  // Whole days until the next payment date (negative once it has passed).
  daysLeft: number;
  remarks: string | null;
  state: PartPaymentState;
  createdByName: string;
};

// A commitment as a row of the Follow-ups "Part payment" tab: the item plus who and which loan it is about.
export type PartPaymentListItem = PartPaymentItem & {
  agreementNo: string;
  customerName: string;
  mobile: string | null;
  dpd: number | null;
  agent: { id: string; name: string } | null;
};

// The filter chips of the Part payment tab.
export const PART_PAYMENT_FILTERS = ["active", "overdue", "done"] as const;
export type PartPaymentFilter = (typeof PART_PAYMENT_FILTERS)[number];
export const PART_PAYMENT_FILTER_LABELS: Record<PartPaymentFilter, string> = { active: "Active", overdue: "Overdue", done: "Completed / cancelled" };

export type PartPaymentListQuery = { q: string; filter: PartPaymentFilter; party?: string; page: number; pageSize: number };
export type PartPaymentListResponse = { items: PartPaymentListItem[]; total: number; page: number; pageSize: number };
