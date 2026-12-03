import { expect, test } from "bun:test";
import { buildAmountDue } from "./amount-due";

const base = { dueNow: 3442, dueEmis: 2, penalty: 0 };
const bounce = (accruedOn: string, due = 590) => ({ name: "Bouncing Charge", amount: 590, received: 0, due, accruedOn });

test("totals overdue EMIs, penalty, bounce and other fees", () => {
  const { total, lines } = buildAmountDue({
    ...base,
    penalty: 100,
    charges: [{ name: "Processing Fee", amount: 349, received: 349, due: 0, accruedOn: "2026-07-20" }, bounce("2026-09-21"), bounce("2026-10-21"), { name: "Late Fee", amount: 50, received: 0, due: 50, accruedOn: null }],
  });
  expect(total).toBe(3442 + 100 + 1180 + 50);
  expect(lines.map((l) => l.key)).toEqual(["emi", "penalty", "bounce", "charge:Late Fee"]);
  expect(lines.find((l) => l.key === "bounce")).toMatchObject({ label: "Bounce charges (2)", amount: 1180, accruedOn: ["2026-09-21", "2026-10-21"] });
});

test("zero bounce charges and fully paid fees never appear", () => {
  const { total, lines } = buildAmountDue({ ...base, charges: [bounce("2026-09-21", 0), { name: "Processing Fee", amount: 349, received: 349, due: 0, accruedOn: null }] });
  expect(lines.map((l) => l.key)).toEqual(["emi"]);
  expect(total).toBe(3442);
});

test("nothing owed gives a zero total and no lines", () => {
  expect(buildAmountDue({ dueNow: 0, dueEmis: 0, penalty: 0, charges: [] })).toEqual({ total: 0, lines: [] });
});
