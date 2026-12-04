import { expect, test } from "bun:test";
import { autoAllocateSchema, bulkReassignSchema, buildDispositionSchema } from "./schemas";

const schema = buildDispositionSchema("2026-11-17");
const errorFields = (input: unknown) => {
  // Remarks are required for every outcome, so tests supply them unless they are testing that rule.
  const r = schema.safeParse({ remarks: "Spoke to the customer", ...(input as object) });
  return r.success ? [] : r.error.issues.map((i) => i.path[0]);
};

test("PTP needs a date and an amount", () => {
  expect(errorFields({ outcome: "PTP" })).toEqual(["ptpDate", "ptpAmount"]);
  expect(errorFields({ outcome: "PTP", ptpDate: "2026-11-20", ptpAmount: 5000 })).toEqual([]);
});

test("PAID / PART_PAID need the amount and the day it was paid; PART_PAID also needs a next follow-up", () => {
  expect(errorFields({ outcome: "PAID" })).toEqual(["paidAmount", "paymentDate"]);
  expect(errorFields({ outcome: "PAID", paidAmount: 100, paymentDate: "2026-11-16" })).toEqual([]);
  expect(errorFields({ outcome: "PART_PAID", paidAmount: 100, paymentDate: "2026-11-16" })).toEqual(["nextFollowUpOn"]);
});

test("a payment date in the future is rejected, today is fine", () => {
  expect(errorFields({ outcome: "PAID", paidAmount: 100, paymentDate: "2026-11-18" })).toEqual(["paymentDate"]);
  expect(errorFields({ outcome: "PAID", paidAmount: 100, paymentDate: "2026-11-17" })).toEqual([]);
});

test("a callback needs a date and a time", () => {
  expect(errorFields({ outcome: "CALLBACK" })).toEqual(["nextFollowUpOn", "callbackTime"]);
  expect(errorFields({ outcome: "CALLBACK", nextFollowUpOn: "2026-11-18", callbackTime: "25:10" })).toEqual(["callbackTime"]);
  expect(errorFields({ outcome: "CALLBACK", nextFollowUpOn: "2026-11-18", callbackTime: "15:30" })).toEqual([]);
});

test("a refusal needs its reason, a dispute needs a category and a description, and an older client's refusal still needs remarks", () => {
  expect(errorFields({ outcome: "REFUSED_DISPUTE", outcomeDetail: "REFUSED" })).toEqual(["reason"]);
  expect(errorFields({ outcome: "REFUSED_DISPUTE", outcomeDetail: "DISPUTE" })).toEqual(["category", "reason"]);
  expect(errorFields({ outcome: "REFUSED_DISPUTE", outcomeDetail: "DISPUTE", category: "Already paid", reason: "Paid last week" })).toEqual([]);
  expect(errorFields({ outcome: "REFUSED_DISPUTE", remarks: "" })).toEqual(["remarks"]);
  expect(errorFields({ outcome: "WRONG_NUMBER", remarks: "   " })).toEqual(["remarks"]);
});

test("No answer, busy and not interested need nothing extra", () => {
  expect(errorFields({ outcome: "NOT_REACHABLE", outcomeDetail: "NO_ANSWER" })).toEqual([]);
  expect(errorFields({ outcome: "NOT_REACHABLE", outcomeDetail: "BUSY", nextFollowUpOn: "2026-11-17" })).toEqual([]);
  expect(errorFields({ outcome: "NOT_INTERESTED" })).toEqual([]);
});

test("a detail that doesn't belong to the outcome is rejected", () => {
  expect(errorFields({ outcome: "PTP", outcomeDetail: "BUSY", ptpDate: "2026-11-20", ptpAmount: 1 })).toEqual(["outcomeDetail"]);
  expect(errorFields({ outcome: "NOT_REACHABLE", outcomeDetail: "DISPUTE" })).toEqual(["outcomeDetail"]);
});

test("a date before today is rejected, today is fine", () => {
  const callback = { outcome: "CALLBACK", callbackTime: "10:00" };
  expect(errorFields({ ...callback, nextFollowUpOn: "2026-11-16" })).toEqual(["nextFollowUpOn"]);
  expect(errorFields({ ...callback, nextFollowUpOn: "2026-11-17" })).toEqual([]);
});

test("fields that don't belong to the outcome are dropped", () => {
  const r = schema.parse({
    outcome: "CALLBACK",
    remarks: "Call back tomorrow",
    nextFollowUpOn: "2026-11-18",
    callbackTime: "10:00",
    ptpAmount: 10,
    paidAmount: 10,
    ptpDate: "2026-11-19",
    transactionRef: "UTR1",
    category: "Already paid",
  });
  expect(r).toMatchObject({ outcome: "CALLBACK", nextFollowUpOn: "2026-11-18", callbackTime: "10:00", responses: [] });
  expect(r.ptpDate).toBeUndefined();
  expect(r.ptpAmount).toBeUndefined();
  expect(r.paidAmount).toBeUndefined();
  expect(r.transactionRef).toBeUndefined();
  expect(r.category).toBeUndefined();
});

test("customer answers need text, can't repeat a question, and empty remarks are dropped", () => {
  const base = { outcome: "NOT_INTERESTED", remarks: "Not interested" };
  expect(errorFields({ ...base, responses: [{ questionId: "q1", response: "  " }] })).toEqual(["responses"]);
  expect(errorFields({ ...base, responses: [{ questionId: "q1", response: "a" }, { questionId: "q1", response: "b" }] })).toEqual(["responses"]);
  const r = schema.parse({ ...base, responses: [{ questionId: "q1", response: " Yes ", remarks: "" }] });
  expect(r.responses).toEqual([{ questionId: "q1", response: "Yes", remarks: undefined }]);
});

test("remarks are required for every outcome, and Other may carry an optional follow-up date", () => {
  expect(errorFields({ outcome: "NOT_INTERESTED", remarks: "" })).toEqual(["remarks"]);
  expect(errorFields({ outcome: "OTHER", remarks: "  " })).toEqual(["remarks"]);
  expect(errorFields({ outcome: "OTHER" })).toEqual([]);
  expect(schema.parse({ outcome: "OTHER", remarks: "Customer abroad", nextFollowUpOn: "2026-11-20" }).nextFollowUpOn).toBe("2026-11-20");
});

test("a PTP plan with several dates is summarised as the earliest date and the total", () => {
  const r = schema.parse({
    outcome: "PTP",
    remarks: "Will pay in two parts",
    ptpPlan: [
      { date: "2026-11-19", amount: 2000 },
      { date: "2026-11-18", amount: 1500.5 },
    ],
  });
  expect(r.ptpPlan).toEqual([
    { date: "2026-11-18", amount: 1500.5 },
    { date: "2026-11-19", amount: 2000 },
  ]);
  expect(r.ptpDate).toBe("2026-11-18");
  expect(r.ptpAmount).toBe(3500.5);
});

test("an old single-date PTP becomes a one-row plan", () => {
  const r = schema.parse({ outcome: "PTP", remarks: "x", ptpDate: "2026-11-20", ptpAmount: 5000 });
  expect(r.ptpPlan).toEqual([{ date: "2026-11-20", amount: 5000 }]);
  expect(r.ptpDate).toBe("2026-11-20");
  expect(r.ptpAmount).toBe(5000);
});

test("a PTP plan needs 1-6 unique dates that are not in the past", () => {
  const row = (date: string) => ({ date, amount: 100 });
  expect(errorFields({ outcome: "PTP", ptpPlan: [] })).toEqual(["ptpPlan"]);
  expect(errorFields({ outcome: "PTP", ptpPlan: [row("2026-11-18"), row("2026-11-18")] })).toEqual(["ptpPlan"]);
  expect(errorFields({ outcome: "PTP", ptpPlan: [row("2026-11-16")] })).toEqual(["ptpPlan"]);
  expect(errorFields({ outcome: "PTP", ptpPlan: [row("2026-11-17")] })).toEqual([]);
  const seven = Array.from({ length: 7 }, (_, i) => row(`2026-11-${20 + i}`));
  expect(errorFields({ outcome: "PTP", ptpPlan: seven })).toEqual(["ptpPlan"]);
  expect(errorFields({ outcome: "PTP", ptpPlan: [{ date: "2026-11-18", amount: 0 }] })).toEqual(["ptpPlan"]);
});

test("a plan is dropped for other outcomes", () => {
  const r = schema.parse({ outcome: "NOT_INTERESTED", remarks: "x", ptpPlan: [{ date: "2026-11-18", amount: 100 }] });
  expect(r.ptpPlan).toBeUndefined();
  expect(r.ptpDate).toBeUndefined();
});

test("a voice note needs both its source and its text, or neither", () => {
  const base = { outcome: "NOT_INTERESTED" };
  expect(errorFields({ ...base, voiceSource: "CUSTOMER" })).toEqual(["voiceNote"]);
  expect(errorFields({ ...base, voiceNote: "Will pay soon" })).toEqual(["voiceSource"]);
  expect(errorFields({ ...base, voiceSource: "RETAILER", voiceNote: "x".repeat(501) })).toEqual(["voiceNote"]);
  expect(errorFields({ ...base, voiceSource: "RETAILER", voiceNote: "Customer is travelling" })).toEqual([]);
  expect(errorFields(base)).toEqual([]);
  const r = schema.parse({ ...base, remarks: "r", voiceSource: "CUSTOMER", voiceNote: "  Needs time  " });
  expect(r.voiceSource).toBe("CUSTOMER");
  expect(r.voiceNote).toBe("Needs time");
  expect(schema.parse({ ...base, remarks: "r" }).voiceSource).toBeUndefined();
});

test("autoAllocateSchema: productIds defaults to empty and rejects non-arrays", () => {
  expect(autoAllocateSchema.parse({ rule: "EQUAL", agentIds: ["a1"] }).productIds).toEqual([]);
  expect(autoAllocateSchema.parse({ rule: "EQUAL", agentIds: ["a1"], productIds: ["p1"] }).productIds).toEqual(["p1"]);
  expect(autoAllocateSchema.safeParse({ rule: "EQUAL", agentIds: ["a1"], productIds: "p1" }).success).toBe(false);
});

test("autoAllocateSchema: exactly one of people or agency", () => {
  expect(autoAllocateSchema.safeParse({ rule: "EQUAL", agencyId: "ag1" }).success).toBe(true);
  expect(autoAllocateSchema.safeParse({ rule: "EQUAL", agentIds: ["a1"] }).success).toBe(true);
  expect(autoAllocateSchema.safeParse({ rule: "EQUAL", agentIds: ["a1"], agencyId: "ag1" }).success).toBe(false);
  expect(autoAllocateSchema.safeParse({ rule: "EQUAL" }).success).toBe(false);
  expect(autoAllocateSchema.safeParse({ rule: "EQUAL", agentIds: [] }).success).toBe(false);
});

test("bulkReassignSchema: exactly one of agent or agency", () => {
  expect(bulkReassignSchema.safeParse({ loanIds: ["L1"], agentId: "a1" }).success).toBe(true);
  expect(bulkReassignSchema.safeParse({ loanIds: ["L1"], agencyId: "ag1" }).success).toBe(true);
  expect(bulkReassignSchema.safeParse({ loanIds: ["L1"], agentId: "a1", agencyId: "ag1" }).success).toBe(false);
  expect(bulkReassignSchema.safeParse({ loanIds: ["L1"] }).success).toBe(false);
});
