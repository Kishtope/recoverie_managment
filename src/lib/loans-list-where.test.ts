import { expect, mock, test } from "bun:test";

// The scope filter belongs to access.ts (tested there); here it is a marker so we can see it is always applied.
mock.module("@/lib/auth", () => ({ loanScopeWhere: () => ({ scoped: true }) }));
const { buildLoanListWhere } = await import("./loans-list-where");

const user = { id: "u1", role: "MANAGER" } as never;
const clauses = (qs: string) => (buildLoanListWhere(user, new URLSearchParams(qs)) as { AND: unknown[] }).AND;

test("the caller's scope is always applied", () => {
  expect(clauses("")[0]).toEqual({ scoped: true });
});

test("settled cases drop out of open tabs and stages only", () => {
  const settled = { settlements: { none: { status: "COMPLETED" } } };
  expect(clauses("tab=new")).toContainEqual(settled);
  expect(clauses("stage=today")).toContainEqual(settled);
  expect(clauses("tab=closed")).not.toContainEqual(settled);
  expect(clauses("")).not.toContainEqual(settled);
});
