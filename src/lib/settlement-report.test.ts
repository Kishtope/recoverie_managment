import { expect, test } from "bun:test";
import { summarizeSettlements, type ReportRow } from "./settlement-report";

const people = new Map([
  ["a1", { name: "Asha", agencyId: "G1", agencyName: "North Agency" }],
  ["a2", { name: "Ravi", agencyId: "G1", agencyName: "North Agency" }],
  ["a3", { name: "Meera", agencyId: null, agencyName: null }],
]);
const row = (over: Partial<ReportRow>): ReportRow => ({ status: "COMPLETED", requestedById: "a1", requestedAmount: 7000, waiverAmount: 3000, recoveredAmount: 7000, ...over });

test("money totals count completed settlements only, and the waiver is a share of the full dues", () => {
  const s = summarizeSettlements([row({}), row({ status: "APPROVED" }), row({ status: "REJECTED" }), row({ status: "EXPIRED" }), row({ status: "PENDING" })], people);
  expect(s.counts).toEqual({ PENDING: 1, APPROVED: 1, REJECTED: 1, EXPIRED: 1, COMPLETED: 1 });
  expect(s.recovered).toBe(7000);
  expect(s.waived).toBe(3000);
  expect(s.waiverPct).toBe(30); // 3,000 of 10,000
});

test("recovered uses what was really paid, falling back to the agreed amount for older rows", () => {
  expect(summarizeSettlements([row({ recoveredAmount: 7500 })], people).recovered).toBe(7500);
  expect(summarizeSettlements([row({ recoveredAmount: null })], people).recovered).toBe(7000);
});

test("agents and agencies are grouped, biggest recovery first, with a no-agency bucket", () => {
  const s = summarizeSettlements([row({ requestedById: "a1" }), row({ requestedById: "a2", requestedAmount: 9000, recoveredAmount: 9000, waiverAmount: 1000 }), row({ requestedById: "a3" }), row({ requestedById: "a1", status: "EXPIRED" })], people);
  expect(s.byAgent.map((l) => [l.name, l.requests, l.completed, l.recovered])).toEqual([["Ravi", 1, 1, 9000], ["Asha", 2, 1, 7000], ["Meera", 1, 1, 7000]]);
  expect(s.byAgency.map((l) => [l.name, l.requests, l.recovered, l.waived])).toEqual([["North Agency", 3, 16000, 4000], ["No agency", 1, 7000, 3000]]);
  expect(s.byAgent[0].waiverPct).toBe(10); // 1,000 of 10,000
});

test("nothing completed gives zeros, not NaN", () => {
  const s = summarizeSettlements([row({ status: "PENDING" })], people);
  expect([s.recovered, s.waived, s.waiverPct]).toEqual([0, 0, 0]);
});
