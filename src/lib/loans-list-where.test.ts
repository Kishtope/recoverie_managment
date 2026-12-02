import { expect, mock, test } from "bun:test";

// The scope filter belongs to access.ts (tested there); here it is a marker so we can see it is always applied.
mock.module("@/lib/auth", () => ({ loanScopeWhere: () => ({ scoped: true }) }));
const { buildLoanListWhere } = await import("./loans-list-where");

const user = { id: "u1", role: "MANAGER" } as never;
const clauses = (qs: string) => (buildLoanListWhere(user, new URLSearchParams(qs)) as { AND: unknown[] }).AND;

test("each settlement filter value keeps the cases that have a settlement in that status", () => {
  const cases: [string, string][] = [["pending", "PENDING"], ["approved", "APPROVED"], ["completed", "COMPLETED"], ["expired", "EXPIRED"], ["rejected", "REJECTED"]];
  for (const [value, status] of cases) expect(clauses(`settlement=${value}`)).toContainEqual({ settlements: { some: { status } } });
});

test("no, 'all' or an unknown settlement filter adds no settlement condition", () => {
  for (const qs of ["", "settlement=all", "settlement=<script>", "settlement=constructor"]) {
    expect(clauses(qs).filter((c) => JSON.stringify(c).includes("settlements"))).toEqual([]);
  }
});

test("the caller's scope is always applied, and the old 'settlement waiting' flag still works", () => {
  expect(clauses("")[0]).toEqual({ scoped: true });
  expect(clauses("flag=settlement-pending")).toContainEqual({ settlements: { some: { status: "PENDING" } } });
});
