import { beforeEach, expect, mock, test } from "bun:test";
import { NextResponse } from "next/server";
import { LmsError } from "@/lib/lms/errors";

let role = "AGENT";
// Loans the signed-in user may see, by id -> agreement number.
const visible = new Map<string, string>([["loan1", "CDL0000012153"]]);
let lmsResult: unknown = null;
let lmsError: LmsError | null = null;
const lmsCalls: string[] = [];
let agreementMissing = false;
// What the loan row holds today (the columns the LMS answer may fill), the finance id we store, and the writes the route made.
let stored: Record<string, unknown> = {};
let financeId: number | null = null;
let financeMissing = false;
let updateFails = false;
const writes: { where: Record<string, unknown>; data: Record<string, unknown> }[] = [];

mock.module("@/lib/auth", () => ({
  requireUser: async (roles?: string[]) =>
    roles && !roles.includes(role) ? { error: NextResponse.json({ error: "no" }, { status: 403 }) } : { user: { id: "u1", role } },
  loanScopeWhere: () => ({}),
}));
mock.module("@/lib/prisma", () => ({
  prisma: {
    loan: {
      // The route asks for { AND: [{ id }, scope] }; pull the id back out.
      findFirst: async ({ where }: { where: { AND: [{ id: string }, unknown] } }) => {
        const agreementNo = visible.get(where.AND[0].id);
        return agreementNo ? { agreementNo, financeId, loanAmount: null, tenureMonths: null, roi: null, disbursedOn: null, totalPaid: null, ...stored, customer: { mobilePrimary: "9754859724" } } : null;
      },
      updateMany: async (arg: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        if (updateFails) throw new Error("db down");
        writes.push(arg);
        return { count: 1 };
      },
    },
  },
}));
mock.module("@/lib/lms/client", () => ({
  getLmsLoanByFinanceId: async (id: number) => {
    lmsCalls.push(`finance:${id}`);
    if (financeMissing) throw new LmsError("NOT_FOUND", "x");
    if (lmsError) throw lmsError;
    return lmsResult;
  },
  getLmsLoanByAgreementNo: async (agreementNo: string) => {
    lmsCalls.push(agreementNo);
    if (agreementMissing) throw new LmsError("NOT_FOUND", "x");
    if (lmsError) throw lmsError;
    return lmsResult;
  },
  getLmsLoanByMobile: async (mobile: string) => {
    lmsCalls.push(`mobile:${mobile}`);
    if (lmsError) throw lmsError;
    return lmsResult;
  },
}));
const { GET } = await import("./route");

const get = async (id: string) => (await GET(new Request("http://x"), { params: Promise.resolve({ id }) })) as Response;

beforeEach(() => {
  role = "AGENT";
  lmsError = null;
  agreementMissing = false;
  stored = {};
  financeId = null;
  financeMissing = false;
  updateFails = false;
  writes.length = 0;
  lmsCalls.length = 0;
  lmsResult = {
    FinanceId: 14137,
    AgreementNo: "CDL0000012153",
    Duration: 1,
    TotalAmount: 1500,
    IndicativeROI: 15.35,
    StartDate: "2026-06-07T00:00:00",
    TotalReceivedAmt: 1540,
    EMI: 3680,
    RepaymentSchedules: [{ InstallmentNo: 1, strDueDate: "2099-01-01", DueAmount: 3680, PaymentStatus: "", PendingAmount: 3680 }],
  };
});

test("a role outside the list is 403 and the LMS is not called", async () => {
  role = "SOMEONE_ELSE";
  expect((await get("loan1")).status).toBe(403);
  expect(lmsCalls).toEqual([]);
});

test("a case outside the caller's scope is 404 and the LMS is not called", async () => {
  const res = await get("someone-elses-loan");
  expect(res.status).toBe(404);
  expect(lmsCalls).toEqual([]);
});

test("looks the loan up by our agreement number and returns the mapped statement, uncached", async () => {
  const res = await get("loan1");
  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(lmsCalls).toEqual(["CDL0000012153"]);
  const body = await res.json();
  expect(body.statement).toMatchObject({ financeId: 14137, agreementNo: "CDL0000012153", emi: 3680, dueNow: 0 });
  expect(body.statement.schedule).toHaveLength(1);
  expect(typeof body.fetchedAt).toBe("string");
});

test("each LMS failure maps to its own status and message", async () => {
  lmsError = new LmsError("NOT_FOUND", "x");
  expect((await get("loan1")).status).toBe(404);
  lmsError = new LmsError("AUTH", "x");
  const auth = await get("loan1");
  expect(auth.status).toBe(502);
  expect((await auth.json()).error).toContain("expired");
  lmsError = new LmsError("UNAVAILABLE", "x");
  expect((await get("loan1")).status).toBe(502);
  lmsError = new LmsError("NOT_CONFIGURED", "x");
  expect((await get("loan1")).status).toBe(503);
});

test("an agreement number the LMS does not know falls back to finding the loan by the customer's mobile", async () => {
  agreementMissing = true;
  const res = await get("loan1");
  expect(res.status).toBe(200);
  expect(lmsCalls).toEqual(["CDL0000012153", "mobile:9754859724"]);
  expect((await res.json()).statement.financeId).toBe(14137);
});

test("uses the stored finance id first and only falls back to the agreement number when the LMS does not know it", async () => {
  financeId = 14137;
  await get("loan1");
  expect(lmsCalls).toEqual(["finance:14137"]);
  lmsCalls.length = 0;
  financeMissing = true;
  expect((await get("loan1")).status).toBe(200);
  expect(lmsCalls).toEqual(["finance:14137", "CDL0000012153"]);
});

test("fills the empty loan columns with one conditional write each, so a stored value is never replaced", async () => {
  await get("loan1");
  expect(writes.map((w) => Object.keys(w.data)[0]).sort()).toEqual(["disbursedOn", "loanAmount", "roi", "tenureMonths", "totalPaid"]);
  // Every write only matches a row where that column is still empty.
  expect(writes.every((w) => Object.keys(w.data).every((k) => w.where[k] === null))).toBe(true);
});

test("writes nothing for columns that already hold a value", async () => {
  stored = { loanAmount: 900, tenureMonths: 6, roi: 12, disbursedOn: new Date(), totalPaid: 5 };
  await get("loan1");
  expect(writes).toEqual([]);
});

test("a failed save does not hide the statement, and an LMS error writes nothing", async () => {
  updateFails = true;
  expect((await get("loan1")).status).toBe(200);
  updateFails = false;
  lmsError = new LmsError("UNAVAILABLE", "x");
  expect((await get("loan1")).status).toBe(502);
  expect(writes).toEqual([]);
});
