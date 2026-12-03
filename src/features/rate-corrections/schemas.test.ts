import { expect, test } from "bun:test";
import { rateCorrectionSchema } from "./schemas";

test("a correction needs a reason and at least one new value", () => {
  expect(rateCorrectionSchema.safeParse({ roi: 24, reason: "Wrong rate keyed in" }).success).toBe(true);
  expect(rateCorrectionSchema.safeParse({ emiAmount: 1500.5, reason: "EMI re-computed" }).success).toBe(true);
  const none = rateCorrectionSchema.safeParse({ reason: "Nothing to change" });
  expect(none.success).toBe(false);
  expect(rateCorrectionSchema.safeParse({ roi: 24, reason: "ab" }).success).toBe(false);
});

test("ROI and EMI must be sensible numbers", () => {
  expect(rateCorrectionSchema.safeParse({ roi: 0, reason: "valid reason" }).success).toBe(false);
  expect(rateCorrectionSchema.safeParse({ roi: 150, reason: "valid reason" }).success).toBe(false);
  expect(rateCorrectionSchema.safeParse({ roi: 12.345, reason: "valid reason" }).success).toBe(false);
  expect(rateCorrectionSchema.safeParse({ emiAmount: -5, reason: "valid reason" }).success).toBe(false);
});
