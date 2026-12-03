import type { LmsCharge, LmsLoanStatement, LmsScheduleRow, LmsScheduleStatus } from "@/features/cases/types";

// The LMS sends numbers as numbers or as strings ("3680.00") and uses "" for nothing; anything unreadable becomes the fallback.
export const num = (value: unknown, fallback = 0) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
};

// Text field, or null when the LMS sent nothing.
const text = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);

// Reads either "2026-11-21T00:00:00" / "2026-11-21" or "20-11-2026" into "yyyy-MM-dd". The LMS uses 0001-01-01 for "no date", which becomes null.
export const toDay = (value: unknown) => {
  const raw = text(value);
  if (!raw) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  const dmy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(raw);
  const day = iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : null;
  return day && !day.startsWith("0001") ? day : null;
};

type Raw = Record<string, unknown>;

// Keeps only objects from a list the LMS may have left out or sent as null.
const rows = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter((v): v is Raw => !!v && typeof v === "object") : []);

// Where one instalment stands on `today`: paid, due earlier, due today or still ahead. Part-paid EMIs follow their due date.
const scheduleStatus = (paid: boolean, dueDate: string, today: string): LmsScheduleStatus => {
  if (paid) return "PAID";
  if (dueDate < today) return "OVERDUE";
  return dueDate === today ? "DUE_TODAY" : "UPCOMING";
};

// Turns the raw LMS loan JSON into the trimmed shape the case page shows. Pure (no network, `today` is passed in) so it is easy to test.
// "Due now" is worked out from the schedule on purpose: the LMS TotalLoanOverdueAmount / LoanTotalDue fields are every remaining EMI, not what is overdue.
export const toLmsStatement = (input: unknown, today: string): LmsLoanStatement => {
  const raw = (input ?? {}) as Raw;

  const schedule: LmsScheduleRow[] = rows(raw.RepaymentSchedules)
    .map((r) => {
      const emi = num(r.DueAmount);
      const paidAmount = num(r.PaidAmount);
      const pendingAmount = num(r.PendingAmount);
      const dueDate = toDay(r.strDueDate) ?? toDay(r.DueDate) ?? "";
      const paid = text(r.PaymentStatus)?.toLowerCase() === "paid" || (paidAmount > 0 && pendingAmount <= 0);
      return {
        installmentNo: num(r.InstallmentNo),
        dueDate,
        emi,
        principal: num(r.Principal),
        interest: num(r.Interest),
        paidAmount,
        paidOn: toDay(r.PaymentDate),
        pendingAmount: paid ? 0 : pendingAmount,
        status: scheduleStatus(paid, dueDate, today),
      };
    })
    .sort((a, b) => a.installmentNo - b.installmentNo);

  const due = schedule.filter((r) => r.status === "OVERDUE" || r.status === "DUE_TODAY");
  const disbursements = rows(raw.DisbursementDetails);
  const charges: LmsCharge[] = rows(raw.VASs).map((v) => ({ name: text(v.Name) ?? "Charge", amount: num(v.Amount), received: num(v.ReceivedAmount), due: num(v.VASDue), accruedOn: toDay(v.StartDate) ?? toDay(v.DueDate) }));

  return {
    financeId: num(raw.FinanceId),
    agreementNo: text(raw.AgreementNo) ?? "",
    loanType: text(raw.LoanType),
    status: text(raw.StatusId),
    disbursementStatus: text(raw.DisbursementStatus),
    loanAmount: num(raw.TotalAmount),
    tenureMonths: num(raw.Duration),
    emi: num(raw.EMI),
    yearlyRoi: num(raw.YearlyInterest),
    startDate: toDay(raw.StartDate),
    emiStartDate: toDay(raw.EMIStartDate),
    emiEndDate: toDay(raw.EMIEndDate),
    nextEmiDueDate: toDay(raw.NextEMIDueDate),
    disbursedAmount: disbursements.length ? disbursements.reduce((sum, d) => sum + num(d.DisbursementAmount), 0) : null,
    disbursedOn: disbursements.length ? toDay(disbursements[0].DisbursementDate) : null,
    utrNo: text(raw.UTRNo),
    repaymentMode: text(raw.ModeOfRePaymentId),
    dpd: num(raw.DPDDays),
    paidEmis: schedule.filter((r) => r.status === "PAID").length,
    totalEmis: schedule.length || num(raw.Duration),
    totalReceived: num(raw.TotalReceivedAmt),
    dueNow: due.reduce((sum, r) => sum + r.pendingAmount, 0),
    dueEmis: due.length,
    penalty: num(raw.LPIDues) + num(raw.DefaultChrages),
    charges,
    schedule,
  };
};
