import { formatInr } from "@/lib/format";
import type { ComparisonRow, ImportedFigures, LmsLoanStatement } from "@/features/cases/types";

// Compares one figure; a value we never imported (null) shows as "-" and is not flagged, since there is nothing to disagree with.
const compare = (key: string, label: string, imported: number | null, lms: number, show: (n: number) => string): ComparisonRow => ({
  key,
  label,
  imported: imported === null ? "-" : show(imported),
  lms: show(lms),
  differs: imported !== null && imported !== lms,
});

// Lines our imported figures up against the LMS ones, row by row, so stale imports stand out. The case page also uses it to flag a mismatch on the tab itself.
export const compareWithLms = (imported: ImportedFigures, lms: LmsLoanStatement): ComparisonRow[] => [
  compare("dpd", "Days past due", imported.dpd, lms.dpd, String),
  compare("emi", "EMI", imported.emiAmount, lms.emi, formatInr),
  compare("pending", "Pending EMIs", imported.pendingEmis, lms.dueEmis, String),
  compare("due", "Overdue / due now", imported.overdueAmount, lms.dueNow, formatInr),
  compare("paid", "Total paid", imported.totalPaid, lms.totalReceived, formatInr),
];
