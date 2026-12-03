import { expect, mock, test } from "bun:test";
import type { EmiDueRow } from "./emi-report";

mock.module("@/lib/prisma", () => ({ prisma: {} }));
const { planEmiSync } = await import("./emi-sync");

const row = (over: Partial<EmiDueRow> = {}): EmiDueRow => ({ FinanceId: 1, AgreementNo: "A1", DueCount: 1, DueAmount: "13", LPC: 5, VASDue: 0, EMIAmount: 1553, ...over });
const loan = (over = {}) => ({ id: "l1", status: "ACTIVE", overdueAmount: 0, pendingEmis: 0, penaltyCharges: 0, emiAmount: 1553, ...over });

test("only the fields that differ are planned, and text amounts are read as numbers", () => {
  const plan = planEmiSync([row()], new Map([["A1", loan()]]));
  expect(plan.changes).toEqual([{ id: "l1", agreementNo: "A1", patch: { overdueAmount: 13, pendingEmis: 1, penaltyCharges: 5 } }]);
});

test("a loan already in step is unchanged", () => {
  const plan = planEmiSync([row()], new Map([["A1", loan({ overdueAmount: 13, pendingEmis: 1, penaltyCharges: 5 })]]));
  expect(plan.changes).toEqual([]);
  expect(plan.unchanged).toBe(1);
});

test("loans we do not hold are counted, never created; closed loans are left alone", () => {
  const plan = planEmiSync([row({ AgreementNo: "ZZ" }), row({ AgreementNo: "C1" })], new Map([["C1", loan({ status: "CLOSED" })]]));
  expect(plan).toMatchObject({ notInApp: 1, closed: 1, changes: [] });
});

test("a row with a non-numeric figure is invalid and changes nothing", () => {
  const plan = planEmiSync([row({ DueAmount: "n/a" }), row({ AgreementNo: "A2", DueCount: 1.5 })], new Map([["A1", loan()], ["A2", loan({ id: "l2" })]]));
  expect(plan.invalid).toBe(2);
  expect(plan.changes).toEqual([]);
});

test("a repeated agreement number keeps its last row", () => {
  const plan = planEmiSync([row({ DueAmount: "1" }), row({ DueAmount: "2" })], new Map([["A1", loan()]]));
  expect(plan.changes[0].patch.overdueAmount).toBe(2);
});

test("a loan with a corrected rate keeps its EMI amount; the other figures still sync", () => {
  const plan = planEmiSync([row({ EMIAmount: 1700 })], new Map([["A1", loan({ rateCorrected: true })]]));
  expect(plan.changes[0].patch).toEqual({ overdueAmount: 13, pendingEmis: 1, penaltyCharges: 5 });
  const uncorrected = planEmiSync([row({ EMIAmount: 1700 })], new Map([["A1", loan()]]));
  expect(uncorrected.changes[0].patch.emiAmount).toBe(1700);
});
