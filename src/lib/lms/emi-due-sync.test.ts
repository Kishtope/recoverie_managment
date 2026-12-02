import { describe, expect, test } from "bun:test";
import { overdueFromSchedule, parseRow } from "./emi-due-sync";

const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe("overdueFromSchedule", () => {
  test("counts days from the oldest unpaid installment due before today", () => {
    const r = overdueFromSchedule(
      [
        { installmentNo: 1, dueDate: day("2026-06-15"), pendingAmount: 0 },
        { installmentNo: 2, dueDate: day("2026-07-15"), pendingAmount: 500 },
        { installmentNo: 3, dueDate: day("2026-08-15"), pendingAmount: 500 },
      ],
      "2026-08-01",
    );
    expect(r).toEqual({ dpd: 17, oldestOverdueEmiNo: 2, oldestOverdueOn: day("2026-07-15") });
  });

  test("is 0 when nothing is overdue", () => {
    expect(overdueFromSchedule([{ installmentNo: 1, dueDate: day("2026-09-01"), pendingAmount: 100 }], "2026-08-01").dpd).toBe(0);
  });
});

describe("parseRow", () => {
  const row = {
    FinanceId: 1,
    AgreementNo: " DPL0000000026 ",
    CustomerName: "HARISH  NAGPURE",
    DueCount: 0,
    DueAmount: "13",
    LPC: 846,
    VASDue: 0,
    EMIAmount: 1553,
    RepaymentSchedules: [
      { InstallmentNo: 1, DueDate: "2026-06-15T00:00:00", EMIAmount: 1553, PaymentStatus: "Partially Paid", PaidAmount: 1540, PendingAmount: 13, PaymentDate: "2026-07-11T00:00:00" },
    ],
  };

  test("cleans the name, reads text numbers and maps the schedule", () => {
    const p = parseRow(row, "2026-08-01")!;
    expect(p.agreementNo).toBe("DPL0000000026");
    expect(p.customerName).toBe("HARISH NAGPURE");
    expect(p.overdueAmount).toBe(13);
    expect(p.installments[0].dueDate).toEqual(day("2026-06-15"));
    expect(p.dpd).toBe(47);
  });

  test("rejects a row without an agreement number or finance id", () => {
    expect(parseRow({ ...row, AgreementNo: "" }, "2026-08-01")).toBeNull();
    expect(parseRow({ ...row, FinanceId: "x" as unknown as number }, "2026-08-01")).toBeNull();
  });
});
