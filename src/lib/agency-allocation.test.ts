import { expect, test } from "bun:test";
import { agencyAgreementError, agencyBranchWhere, capAssignments } from "./agency-allocation";

test("agreement window: inside, on the edges, before and after", () => {
  expect(agencyAgreementError(null, null, "2026-12-04")).toBeNull();
  expect(agencyAgreementError("2026-12-04", "2026-12-04", "2026-12-04")).toBeNull();
  expect(agencyAgreementError("2026-12-05", null, "2026-12-04")).toContain("starts");
  expect(agencyAgreementError(null, "2026-12-03", "2026-12-04")).toContain("ended");
});

test("branch filter is an OR of pairs, or empty without access rows", () => {
  expect(agencyBranchWhere([])).toEqual({});
  expect(agencyBranchWhere([{ company: "AF", branch: "Balaghat" }, { company: "MF", branch: "Seoni" }])).toEqual({
    OR: [{ company: "AF", branch: "Balaghat" }, { company: "MF", branch: "Seoni" }],
  });
});

test("cap keeps the first N assignments and unassigns the rest", () => {
  const plan = { assignments: [{ loanId: "L1", agentId: "a" }, { loanId: "L2", agentId: "b" }, { loanId: "L3", agentId: "a" }], unassigned: ["L9"] };
  expect(capAssignments(plan, null)).toBe(plan);
  expect(capAssignments(plan, 5)).toBe(plan);
  expect(capAssignments(plan, 2)).toEqual({ assignments: plan.assignments.slice(0, 2), unassigned: ["L9", "L3"] });
  expect(capAssignments(plan, 0).assignments).toHaveLength(0);
});
