import { expect, test } from "bun:test";
import { toLmsStatement } from "./map-loan";

// Trimmed copy of the real LMS response for loan 14137 (CDL0000012153): EMI 1 paid, EMIs 2-7 not yet due. Note the string PaidAmount and dd-MM-yyyy PaymentDate.
const unpaid = (installmentNo: number, due: string, principal: number, interest: number) => ({
  InstallmentNo: installmentNo,
  DueDate: `${due}T00:00:00`,
  strDueDate: due,
  DueAmount: 3680,
  Principal: principal,
  Interest: interest,
  PaidAmount: "",
  PaymentDate: "",
  PaymentStatus: "",
  PendingAmount: 3680,
});

const raw = {
  FinanceId: 14137,
  LoanType: "PersonalLoan",
  TotalAmount: 23306,
  Duration: 7,
  EMI: 3680,
  YearlyInterest: 30.81,
  StartDate: "2026-10-20T00:00:00",
  EMIStartDate: "2026-11-21T00:00:00",
  EMIEndDate: "2027-05-21T00:00:00",
  NextEMIDueDate: "2026-12-21T00:00:00",
  DPDDays: 0,
  AgreementNo: "CDL0000012153",
  StatusId: "Open",
  DisbursementStatus: "Disbursed",
  UTRNo: "629317095271",
  ModeOfRePaymentId: "Cash",
  TotalReceivedAmt: 3680,
  LPIDues: 0,
  DefaultChrages: 0,
  // The trap: these are the six remaining EMIs, not an overdue amount.
  TotalLoanOverdueAmount: 22080,
  LoanTotalDue: 22080,
  DisbursementDetails: [{ DisbursementDate: "2026-10-20T00:00:00", DisbursementAmount: 22856, Ledger: "CDL-Bank A/c ICICI-16" }],
  VASs: [{ Name: "Processing Fee", Amount: 450, ReceivedAmount: 450, VASDue: 0, StartDate: "2026-10-20T00:00:00", DueDate: "2026-10-20T00:00:00" }],
  RepaymentSchedules: [
    { InstallmentNo: 1, DueDate: "2026-11-21T00:00:00", strDueDate: "2026-11-21", DueAmount: 3680, Principal: 3082, Interest: 598, PaidAmount: "3680.00", PaymentDate: "20-11-2026", PaymentStatus: "Paid", PendingAmount: 0 },
    unpaid(2, "2026-12-21", 3161, 519),
    unpaid(3, "2027-01-21", 3242, 438),
    unpaid(4, "2027-02-21", 3325, 355),
    unpaid(5, "2027-03-21", 3411, 269),
    unpaid(6, "2027-04-21", 3498, 182),
    unpaid(7, "2027-05-21", 3587, 93),
  ],
};

test("the sample loan on 2 Dec 2026: one EMI paid, nothing due, the rest upcoming", () => {
  const s = toLmsStatement(raw, "2026-12-02");
  expect(s.agreementNo).toBe("CDL0000012153");
  expect(s.paidEmis).toBe(1);
  expect(s.totalEmis).toBe(7);
  expect(s.dueNow).toBe(0);
  expect(s.dueEmis).toBe(0);
  expect(s.schedule.map((r) => r.status)).toEqual(["PAID", "UPCOMING", "UPCOMING", "UPCOMING", "UPCOMING", "UPCOMING", "UPCOMING"]);
});

test("normalises the LMS formats: string amounts, dd-MM-yyyy dates, ISO dates", () => {
  const s = toLmsStatement(raw, "2026-12-02");
  expect(s.schedule[0]).toMatchObject({ paidAmount: 3680, paidOn: "2026-11-20", dueDate: "2026-11-21", pendingAmount: 0 });
  expect(s.schedule[1]).toMatchObject({ paidAmount: 0, paidOn: null, pendingAmount: 3680 });
  expect(s.startDate).toBe("2026-10-20");
  expect(s.nextEmiDueDate).toBe("2026-12-21");
  expect(s.disbursedAmount).toBe(22856);
  expect(s.disbursedOn).toBe("2026-10-20");
  expect(s.charges).toEqual([{ name: "Processing Fee", amount: 450, received: 450, due: 0, accruedOn: "2026-10-20" }]);
});

test("never reports the LMS total-overdue field (every remaining EMI) as what is due", () => {
  expect(toLmsStatement(raw, "2026-12-02").dueNow).not.toBe(22080);
});

test("an unpaid EMI past its due date is overdue and counts toward due now; today's EMI is due today", () => {
  const late = toLmsStatement(raw, "2027-01-21"); // EMI 2 (21 Dec) is late, EMI 3 (21 Jan) is due today
  expect(late.schedule.map((r) => r.status).slice(0, 4)).toEqual(["PAID", "OVERDUE", "DUE_TODAY", "UPCOMING"]);
  expect(late.dueEmis).toBe(2);
  expect(late.dueNow).toBe(7360);
});

test("a part-paid EMI keeps its pending balance and follows its due date", () => {
  const partial = { ...raw, RepaymentSchedules: [{ ...unpaid(1, "2026-11-21", 3082, 598), PaidAmount: "1000.00", PaymentDate: "20-11-2026", PendingAmount: 2680 }] };
  const s = toLmsStatement(partial, "2026-12-02");
  expect(s.schedule[0]).toMatchObject({ status: "OVERDUE", paidAmount: 1000, pendingAmount: 2680 });
  expect(s.dueNow).toBe(2680);
});

test("missing lists and the 0001-01-01 date do not break the mapper", () => {
  const s = toLmsStatement({ FinanceId: 1, AgreementNo: "X", Duration: 12, TargetClosureDate: "", StartDate: "0001-01-01T00:00:00" }, "2026-12-02");
  expect(s.schedule).toEqual([]);
  expect(s.totalEmis).toBe(12); // falls back to the loan tenure
  expect(s.startDate).toBeNull();
  expect(s.disbursedAmount).toBeNull();
  expect(s.charges).toEqual([]);
});

test("a bounce charge keeps the date the LMS applied it (VASs[].StartDate, else DueDate)", () => {
  const s = toLmsStatement(
    { ...raw, VASs: [{ Name: "Bouncing Charge", Amount: 590, ReceivedAmount: 0, VASDue: 590, StartDate: "2026-09-21T00:00:00", DueDate: "2026-09-21T00:00:00" }, { Name: "Bouncing Charge", Amount: 590, ReceivedAmount: 0, VASDue: 590, DueDate: "2026-10-21T00:00:00" }] },
    "2026-12-02",
  );
  expect(s.charges.map((c) => c.accruedOn)).toEqual(["2026-09-21", "2026-10-21"]);
  expect(s.charges[0]).toMatchObject({ amount: 590, due: 590 });
});
