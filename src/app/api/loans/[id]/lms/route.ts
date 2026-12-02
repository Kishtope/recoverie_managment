import { NextResponse } from "next/server";
import { loanScopeWhere, requireUser } from "@/lib/auth";
import { todayIst } from "@/lib/dates";
import { getLmsLoanByAgreementNo, getLmsLoanByMobile } from "@/lib/lms/client";
import { LmsError, type LmsErrorCode } from "@/lib/lms/errors";
import { toLmsStatement } from "@/lib/lms/map-loan";
import { prisma } from "@/lib/prisma";
import type { LmsStatementResponse } from "@/features/cases/types";

// HTTP status and a plain message for each way the LMS call can fail; the case page shows the message as is.
const FAILURES: Record<LmsErrorCode, { status: number; error: string }> = {
  NOT_FOUND: { status: 404, error: "This loan was not found in the LMS." },
  AUTH: { status: 502, error: "The LMS sign-in has expired. Ask an Admin to update the LMS credentials." },
  NOT_CONFIGURED: { status: 503, error: "The LMS connection is not set up yet." },
  UNAVAILABLE: { status: 502, error: "The LMS is not responding. Try again in a moment." },
};

// Looks the loan up by agreement number; when the LMS does not know that number, falls back to finding the customer's loan by mobile (Customer Dedupe).
const fetchLmsLoan = async (agreementNo: string, mobile: string | null) => {
  try {
    return await getLmsLoanByAgreementNo(agreementNo);
  } catch (error) {
    if (error instanceof LmsError && error.code === "NOT_FOUND" && mobile) return getLmsLoanByMobile(mobile);
    throw error;
  }
};

// The loan as the LMS reports it right now (terms, dues and the EMI schedule). Read-only; our own data is never changed. A case outside the caller's scope is a 404
// (not 403) so its existence is not leaked; the scope is checked from the database before the LMS is ever called.
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const loan = await prisma.loan.findFirst({ where: { AND: [{ id }, loanScopeWhere(auth.user)] }, select: { agreementNo: true, customer: { select: { mobilePrimary: true } } } });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });

  try {
    const statement = toLmsStatement(await fetchLmsLoan(loan.agreementNo, loan.customer.mobilePrimary), todayIst());
    const body: LmsStatementResponse = { statement, fetchedAt: new Date().toISOString() };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof LmsError) {
      const { status, error: message } = FAILURES[error.code];
      return NextResponse.json({ error: message }, { status });
    }
    throw error;
  }
};
