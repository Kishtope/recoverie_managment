import { expect, test } from "bun:test";
import { toLoanFill, type LoanFillTarget } from "./loan-fill";

const empty: LoanFillTarget = { loanAmount: null, tenureMonths: null, roi: null, disbursedOn: null, totalPaid: null };
const lms = { TotalAmount: 1500, Duration: 1, IndicativeROI: 15.353175, StartDate: "2026-06-07T00:00:00", TotalReceivedAmt: 1540 };

test("fills every empty column from the LMS answer", () => {
  expect(toLoanFill(lms, empty)).toEqual({ loanAmount: 1500, tenureMonths: 1, roi: 15.35, disbursedOn: new Date("2026-06-07T00:00:00.000Z"), totalPaid: 1540 });
});

test("never replaces a value that is already stored", () => {
  const full: LoanFillTarget = { loanAmount: 900, tenureMonths: 6, roi: 12, disbursedOn: new Date("2026-01-01T00:00:00.000Z"), totalPaid: 0 };
  expect(toLoanFill(lms, full)).toEqual({});
});

test("fills only the columns that are empty", () => {
  expect(toLoanFill(lms, { ...empty, loanAmount: 900, roi: 12 })).toEqual({ tenureMonths: 1, disbursedOn: new Date("2026-06-07T00:00:00.000Z"), totalPaid: 1540 });
});

test("ignores empty, zero and 'no date' answers from the LMS", () => {
  expect(toLoanFill({ TotalAmount: 0, Duration: "", IndicativeROI: null, StartDate: "0001-01-01T00:00:00", TotalReceivedAmt: 0 }, empty)).toEqual({});
});

test("reads text numbers and survives a malformed answer", () => {
  expect(toLoanFill({ TotalAmount: "2500.00" }, empty)).toEqual({ loanAmount: 2500 });
  expect(toLoanFill(null, empty)).toEqual({});
  expect(toLoanFill("nope", empty)).toEqual({});
});
