// One settlement offer on a case as the case page shows it.
export type SettlementItem = {
  id: string;
  // The agreement the offer is on, and whether that is the case being viewed (a customer's offers on their other loans are shown read-only).
  agreementNo: string;
  thisCase: boolean;
  requestedAmount: number;
  waiverAmount: number;
  waiverPct: number;
  remarks: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED" | "COMPLETED";
  requestedBy: string | null; // name
  decidedBy: string | null; // name
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  // Last day the customer may pay ("yyyy-MM-dd"); null on offers approved before deadlines existed.
  validTill: string | null;
  // Days left to pay while APPROVED (0 on the last day, negative once passed); null without a deadline.
  daysLeft: number | null;
  // Payments received inside the offer's window while APPROVED / EXPIRED, and how much of the agreed amount is still to come; null otherwise.
  paidAmount: number | null;
  shortBy: number | null;
  // The day the payments covered the offer ("yyyy-MM-dd"); set when COMPLETED.
  completedAt: string | null;
  // What the customer actually paid inside the window; set when COMPLETED (shown on the closure letter).
  recoveredAmount: number | null;
  // Pre-filled deadline for the approve dialog (today + the Admin's validity days); only set while PENDING.
  defaultValidTill: string | null;
  // Why it cannot be approved right now (dispute or do-not-call), whoever asks; null when nothing blocks it.
  approveBlockedReason: string | null;
  // True when the signed-in user may approve it (an Admin, or a Manager within the Admin's limit).
  canApprove: boolean;
  // True when the signed-in user may reject it (Admin or Manager).
  canReject: boolean;
};
