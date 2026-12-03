import { expect, mock, test } from "bun:test";

// The helpers under test are pure; the database module is stubbed so importing them never opens a connection.
mock.module("@/lib/prisma", () => ({ prisma: {} }));
const { isCovered, toPartPaymentItem } = await import("./part-payment");

const row = (over: Record<string, unknown> = {}) =>
  ({
    id: "p1",
    loanId: "l1",
    agreedAmount: { toNumber: () => 100 },
    startedOn: new Date("2026-12-01T00:00:00.000Z"),
    nextPaymentOn: new Date("2026-12-10T00:00:00.000Z"),
    remarks: null,
    status: "ACTIVE",
    createdBy: { name: "Asha" },
    ...over,
  }) as never;

test("isCovered compares in whole paise", () => {
  expect(isCovered(100, 89.1 + 10.9)).toBe(true);
  expect(isCovered(0.3, 0.1 + 0.2)).toBe(true);
  expect(isCovered(100, 99.99)).toBe(false);
});

test("an open plan shows the balance and the days left", () => {
  const item = toPartPaymentItem(row(), 89, "2026-12-05");
  expect(item).toMatchObject({ agreedAmount: 100, paid: 89, balance: 11, daysLeft: 5, state: "ACTIVE" });
});

test("an open plan past its next payment date is overdue", () => {
  expect(toPartPaymentItem(row(), 40, "2026-12-11")).toMatchObject({ state: "OVERDUE", daysLeft: -1, balance: 60 });
});

test("a paid-up or closed plan keeps its status and never shows a negative balance", () => {
  expect(toPartPaymentItem(row({ status: "COMPLETED" }), 120, "2026-12-20")).toMatchObject({ state: "COMPLETED", balance: 0 });
  expect(toPartPaymentItem(row({ status: "CANCELLED" }), 0, "2026-12-20").state).toBe("CANCELLED");
});
