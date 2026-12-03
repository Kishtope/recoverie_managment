import { expect, test } from "bun:test";
import { createPartPaymentSchema } from "./schemas";
import { toPartPaymentItem, type PartPaymentRow } from "@/lib/part-payment";

const errorFields = (input: unknown) => {
  const r = createPartPaymentSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path[0]);
};
const base = { agreedAmount: 100, nextPaymentOn: "2026-12-20" };

test("a plan needs an agreed amount and the date the balance is due", () => {
  expect(errorFields({})).toEqual(["agreedAmount", "nextPaymentOn"]);
  expect(errorFields(base)).toEqual([]);
});

test("paid now is optional, needs a mode, and must leave a balance", () => {
  expect(errorFields({ ...base, paidNow: 89, mode: "UPI" })).toEqual([]);
  expect(errorFields({ ...base, paidNow: 89 })).toEqual(["mode"]);
  expect(errorFields({ ...base, paidNow: 100, mode: "UPI" })).toEqual(["paidNow"]);
  expect(errorFields({ ...base, paidNow: 0 })).toEqual([]);
});

// A row as the database returns it; amounts are Decimal-like (toNumber).
const row = (over: Partial<{ status: "ACTIVE" | "COMPLETED" | "CANCELLED"; next: string }> = {}) =>
  ({
    id: "p1",
    loanId: "l1",
    agreedAmount: { toNumber: () => 100 },
    startedOn: new Date("2026-12-01T00:00:00.000Z"),
    nextPaymentOn: new Date(`${over.next ?? "2026-12-10"}T00:00:00.000Z`),
    remarks: null,
    status: over.status ?? "ACTIVE",
    createdBy: { name: "Asha" },
  }) as unknown as PartPaymentRow;

test("balance is agreed minus paid, never below zero", () => {
  expect(toPartPaymentItem(row(), 89, "2026-12-03").balance).toBe(11);
  expect(toPartPaymentItem(row(), 100.5, "2026-12-03").balance).toBe(0);
  expect(toPartPaymentItem(row(), 89.1, "2026-12-03").balance).toBe(10.9);
});

test("state follows the next payment date for open plans", () => {
  expect(toPartPaymentItem(row({ next: "2026-12-10" }), 0, "2026-12-03")).toMatchObject({ state: "ACTIVE", daysLeft: 7 });
  expect(toPartPaymentItem(row({ next: "2026-12-03" }), 0, "2026-12-03")).toMatchObject({ state: "ACTIVE", daysLeft: 0 });
  expect(toPartPaymentItem(row({ next: "2026-12-01" }), 0, "2026-12-03")).toMatchObject({ state: "OVERDUE", daysLeft: -2 });
  expect(toPartPaymentItem(row({ status: "COMPLETED", next: "2026-12-01" }), 100, "2026-12-03").state).toBe("COMPLETED");
  expect(toPartPaymentItem(row({ status: "CANCELLED" }), 0, "2026-12-03").state).toBe("CANCELLED");
});
