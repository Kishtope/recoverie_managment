import { expect, mock, test } from "bun:test";

mock.module("@/lib/prisma", () => ({ prisma: {} }));
const { normaliseMobile, parseNumbers, planRecipients, summarisePlan } = await import("./broadcast");

type Loan = Parameters<typeof planRecipients>[1][number];
const loan = (over: Omit<Partial<Loan>, "customer"> & { customer?: Partial<Loan["customer"]> } = {}): Loan => ({
  id: "L1",
  agreementNo: "AG-1",
  overdueAmount: { toNumber: () => 1500 },
  oldestOverdueOn: new Date("2026-11-20T00:00:00.000Z"),
  dispositions: [],
  ...over,
  customer: { name: "Asha", mobilePrimary: "9876543210", mobileAlt: null, doNotCall: false, ...over.customer },
});

test("mobile numbers are reduced to 10 digits and only 6-9 starts are valid", () => {
  expect(normaliseMobile("+91 98765-43210")).toBe("9876543210");
  expect(normaliseMobile("09876543210")).toBe("9876543210");
  expect(normaliseMobile("1234567890")).toBeNull();
  expect(normaliseMobile("98765")).toBeNull();
  expect(normaliseMobile(null)).toBeNull();
});

test("pasted numbers are split on lines / commas, de-duplicated, and bad entries reported", () => {
  const { valid, invalid } = parseNumbers("9876543210\n9876543210, +919123456780;abc  12345");
  expect(valid).toEqual(["9876543210", "9123456780"]);
  expect(invalid).toEqual(["abc", "12345"]);
});

test("a case gets its message filled in and is ready to send", () => {
  const [r] = planRecipients("Hi {name}, loan {agreementNo} is overdue.", [loan()], []);
  expect(r).toMatchObject({ loanId: "L1", mobile: "9876543210", status: "PENDING", error: null, text: "Hi Asha, loan AG-1 is overdue." });
});

test("do-not-call, no mobile and a placeholder with no value are skipped with a reason", () => {
  const plan = planRecipients("Pay by {ptpDate}", [loan({ id: "A" }), loan({ id: "B", customer: { doNotCall: true } }), loan({ id: "C", customer: { mobilePrimary: null } })], []);
  expect(plan.map((p) => [p.loanId, p.status])).toEqual([["A", "SKIPPED"], ["B", "SKIPPED"], ["C", "SKIPPED"]]);
  expect(plan[0].error).toContain("{ptpDate}");
  expect(plan[1].error).toMatch(/not to be contacted/);
  expect(plan[2].error).toMatch(/No usable mobile/);
});

test("the alternate mobile is used when the primary is unusable", () => {
  const [r] = planRecipients("Hello", [loan({ customer: { mobilePrimary: "123", mobileAlt: "9123456780" } })], []);
  expect(r.mobile).toBe("9123456780");
});

test("pasted numbers are sent a plain message but skipped when it needs case values", () => {
  expect(planRecipients("Office closed on Sunday", [], ["9876543210"])[0]).toMatchObject({ loanId: null, status: "PENDING" });
  const skipped = planRecipients("Hi {name}", [], ["9876543210"])[0];
  expect(skipped.status).toBe("SKIPPED");
  expect(skipped.error).toContain("{name}");
});

test("the same number and text is only sent once, and the summary counts the rest", () => {
  const plan = planRecipients("Hello", [loan({ id: "A" }), loan({ id: "B" })], ["9876543210"]);
  expect(plan.filter((p) => p.status === "PENDING")).toHaveLength(1);
  const withSkips = planRecipients("Hello", [loan({ customer: { doNotCall: true } })], ["9123456780"]);
  expect(summarisePlan(withSkips)).toEqual({ sendable: 1, skipped: 1, skippedReasons: { "Customer asked not to be contacted": 1 } });
});
