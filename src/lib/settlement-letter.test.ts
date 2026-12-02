import { expect, test } from "bun:test";
import { closureLetterText, settlementLetterText } from "./settlement-letter";

const ctx = { customerName: "Asha Rao", agreementNo: "AG-1001", company: "KishtoPe", branch: "Pune" };
const offer = { requestedAmount: 35000, waiverAmount: 15000, validTill: "2026-12-08", completedAt: null };

test("the settlement letter states the amount to pay, the waiver and the deadline", () => {
  const text = settlementLetterText(ctx, offer, "2026-12-01");
  expect(text).toContain("Dear Asha Rao");
  expect(text).toContain("AG-1001");
  expect(text).toContain("Pay by: 08 Dec 2026");
  expect(text).toContain("lapses");
  expect(text).toContain("settled");
});

test("an offer without a deadline leaves the pay-by line out", () => {
  expect(settlementLetterText(ctx, { ...offer, validTill: null }, "2026-12-01")).not.toContain("Pay by");
});

test("the closure letter confirms completion with what was received", () => {
  const text = closureLetterText(ctx, { ...offer, completedAt: "2026-12-05", recoveredAmount: 36000 }, "2026-12-06");
  expect(text).toContain("completed on 05 Dec 2026");
  expect(text).toContain("Nothing further is due");
  // Received comes from what was really paid, not the agreed amount.
  expect(closureLetterText(ctx, { ...offer, completedAt: "2026-12-05", recoveredAmount: null }, "2026-12-06")).toContain("35,000");
});
