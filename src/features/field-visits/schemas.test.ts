import { describe, expect, test } from "bun:test";
import { fieldVisitOutcomeSchema, updateFieldVisitSchema } from "./schemas";

describe("fieldVisitOutcomeSchema", () => {
  test("a paid outcome needs an amount and a mode", () => {
    expect(fieldVisitOutcomeSchema.safeParse({ outcome: "PAID" }).success).toBe(false);
    expect(fieldVisitOutcomeSchema.safeParse({ outcome: "PAID", collectedAmount: 500, paymentMode: "CASH" }).success).toBe(true);
  });
  test("a promise needs a date and an amount", () => {
    expect(fieldVisitOutcomeSchema.safeParse({ outcome: "PTP", ptpDate: "2026-12-10" }).success).toBe(false);
    expect(fieldVisitOutcomeSchema.safeParse({ outcome: "PTP", ptpDate: "2026-12-10", ptpAmount: 1000 }).success).toBe(true);
  });
  test("not found needs nothing else; a dispute needs remarks", () => {
    expect(fieldVisitOutcomeSchema.safeParse({ outcome: "CUSTOMER_NOT_FOUND" }).success).toBe(true);
    expect(fieldVisitOutcomeSchema.safeParse({ outcome: "REFUSED_DISPUTE" }).success).toBe(false);
  });
});

describe("updateFieldVisitSchema", () => {
  test("accepts each action and rejects unknown ones", () => {
    expect(updateFieldVisitSchema.safeParse({ action: "assign", fieldAgentId: null }).success).toBe(true);
    expect(updateFieldVisitSchema.safeParse({ action: "check-in" }).success).toBe(true);
    expect(updateFieldVisitSchema.safeParse({ action: "check-in", lat: 200 }).success).toBe(false);
    expect(updateFieldVisitSchema.safeParse({ action: "nope" }).success).toBe(false);
  });
});
