import { expect, test } from "bun:test";
import { canDecideSettlement, daysLeft, defaultValidTill, isOfferExpired, settlementOfferError, validTillError, waiverFor, waiverPct } from "./settlement";

test("waiver is the overdue minus the offer, as a percentage of the overdue", () => {
  expect(waiverFor(10000, 7000)).toBe(3000);
  expect(waiverPct(10000, 3000)).toBe(30);
  expect(waiverPct(0, 0)).toBe(0);
  expect(waiverFor(1000, 1500)).toBe(0);
});

test("a Manager decides only within the limit; an Admin always; nobody else", () => {
  expect(canDecideSettlement("MANAGER", 20, 20)).toBe(true);
  expect(canDecideSettlement("MANAGER", 20.01, 20)).toBe(false);
  expect(canDecideSettlement("ADMIN", 90, 20)).toBe(true);
  expect(canDecideSettlement("AGENCY_OWNER", 1, 20)).toBe(false);
  expect(canDecideSettlement("AGENT", 1, 20)).toBe(false);
});

test("an offer must be positive and below the overdue amount", () => {
  expect(settlementOfferError(null, 100)).toContain("nothing overdue");
  expect(settlementOfferError(5000, 0)).toContain("Enter the amount");
  expect(settlementOfferError(5000, 5000)).toContain("less than");
  expect(settlementOfferError(5000, 4000)).toBeNull();
});

test("the default deadline is today plus the validity days", () => {
  expect(defaultValidTill("2026-12-01", 7)).toBe("2026-12-08");
  expect(defaultValidTill("2026-12-28", 7)).toBe("2027-01-04");
});

test("a deadline must be a real day from today up to the maximum", () => {
  expect(validTillError(null, "2026-12-01", 60)).toContain("Pick");
  expect(validTillError("01/12/2026", "2026-12-01", 60)).toContain("Pick");
  expect(validTillError("2026-11-30", "2026-12-01", 60)).toContain("past");
  expect(validTillError("2026-12-01", "2026-12-01", 60)).toBeNull();
  expect(validTillError("2027-01-30", "2026-12-01", 60)).toBeNull();
  expect(validTillError("2027-01-31", "2026-12-01", 60)).toContain("at most 60");
});

test("an offer lapses the day after its deadline; no deadline never lapses", () => {
  expect(isOfferExpired("2026-12-01", "2026-12-01")).toBe(false);
  expect(isOfferExpired("2026-12-01", "2026-12-02")).toBe(true);
  expect(isOfferExpired(null, "2030-01-01")).toBe(false);
});

test("days left counts down to 0 on the last day", () => {
  expect(daysLeft("2026-12-04", "2026-12-01")).toBe(3);
  expect(daysLeft("2026-12-01", "2026-12-01")).toBe(0);
  expect(daysLeft("2026-11-30", "2026-12-01")).toBe(-1);
  expect(daysLeft(null, "2026-12-01")).toBeNull();
});
