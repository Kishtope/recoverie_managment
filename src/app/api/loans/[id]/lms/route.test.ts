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
        return agreementNo ? { agreementNo, customer: { mobilePrimary: "9754859724" } } : null;
      },
    },
  },
}));
mock.module("@/lib/lms/client", () => ({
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
  lmsCalls.length = 0;
  lmsResult = {
    FinanceId: 14137,
    AgreementNo: "CDL0000012153",
    Duration: 1,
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
