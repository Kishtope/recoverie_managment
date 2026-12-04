// Mirrors the Prisma enums so client code never imports the generated client.
export const FIELD_VISIT_STATUSES = ["OPEN", "ASSIGNED", "CHECKED_IN", "COMPLETED", "CANCELLED"] as const;
export type FieldVisitStatus = (typeof FIELD_VISIT_STATUSES)[number];
export const FIELD_VISIT_STATUS_LABELS: Record<FieldVisitStatus, string> = {
  OPEN: "Unassigned",
  ASSIGNED: "Assigned",
  CHECKED_IN: "Checked in",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const FIELD_VISIT_OUTCOMES = ["PAID", "PART_PAID", "PTP", "CUSTOMER_NOT_FOUND", "ADDRESS_WRONG", "REFUSED_DISPUTE"] as const;
export type FieldVisitOutcome = (typeof FIELD_VISIT_OUTCOMES)[number];
export const FIELD_VISIT_OUTCOME_LABELS: Record<FieldVisitOutcome, string> = {
  PAID: "Paid in full",
  PART_PAID: "Part paid",
  PTP: "Promise to pay",
  CUSTOMER_NOT_FOUND: "Customer not found",
  ADDRESS_WRONG: "Address wrong",
  REFUSED_DISPUTE: "Refused / dispute",
};

export const FIELD_VISIT_SOURCE_LABELS = { NOT_REACHABLE_3X: "Not reachable on calls", MANUAL: "Sent by a manager" } as const;
export type FieldVisitSource = keyof typeof FIELD_VISIT_SOURCE_LABELS;

// List filters. "active" = still needs work. A field agent uses all but "unassigned"; Admin / Manager / Agency owner use all of them.
export const FIELD_VISIT_FILTERS = ["active", "unassigned", "today", "overdue", "upcoming", "done"] as const;
export type FieldVisitFilter = (typeof FIELD_VISIT_FILTERS)[number];
export const FIELD_VISIT_FILTER_LABELS: Record<FieldVisitFilter, string> = {
  active: "All open",
  unassigned: "Unassigned",
  today: "Today",
  overdue: "Overdue",
  upcoming: "Upcoming",
  done: "Done",
};

// One visit as the list shows it; dates are "yyyy-MM-dd" (timestamps are ISO), amounts plain numbers, the mobile is masked.
export type FieldVisitItem = {
  id: string;
  loanId: string;
  agreementNo: string;
  customerName: string;
  mobile: string | null;
  address: string | null;
  area: string | null;
  pin: string | null;
  landmark: string | null;
  dpd: number | null;
  overdueAmount: number | null;
  status: FieldVisitStatus;
  source: FieldVisitSource;
  dueOn: string;
  fieldAgent: { id: string; name: string } | null;
  checkInAt: string | null;
  outcome: FieldVisitOutcome | null;
  visitedAt: string | null;
  collectedAmount: number | null;
  paymentMode: string | null;
  receiptNo: string | null;
  ptpDate: string | null;
  ptpAmount: number | null;
  hasPhoto: boolean;
  remarks: string | null;
  createdAt: string;
};

export type FieldVisitListQuery = { q: string; filter: FieldVisitFilter; page: number; pageSize: number };
export type FieldVisitListResponse = {
  items: FieldVisitItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<FieldVisitFilter, number>;
};

export type FieldAgentOption = { id: string; name: string };
