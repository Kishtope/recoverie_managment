import { NextResponse } from "next/server";
import { loanScopeWhere, requireUser } from "@/lib/auth";
import { todayIst } from "@/lib/dates";
import { getLmsLoanByAgreementNo, getLmsLoanByFinanceId, getLmsLoanByMobile } from "@/lib/lms/client";
import { LmsError, type LmsErrorCode } from "@/lib/lms/errors";
import { toLoanFill } from "@/lib/lms/loan-fill";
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

// Looks the loan up by its LMS finance id when we hold it, else by agreement number; when the LMS does not know the loan, falls back to finding the
// customer's loan by mobile (Customer Dedupe). Only a NOT_FOUND moves on to the next lookup.
const fetchLmsLoan = async (financeId: number | null, agreementNo: string, mobile: string | null) => {
  const notFound = (error: unknown) => error instanceof LmsError && error.code === "NOT_FOUND";
  try {
    if (financeId !== null) {
      try {
        return await getLmsLoanByFinanceId(financeId);
      } catch (error) {
        if (!notFound(error)) throw error;
      }
    }
    return await getLmsLoanByAgreementNo(agreementNo);
  } catch (error) {
    if (notFound(error) && mobile) return getLmsLoanByMobile(mobile);
    throw error;
  }
};

// Writes the fields the LMS answer can fill, one conditional update per field (`where field is null`), so a value already stored, or one saved by a
// concurrent open of the same case, is never replaced.
const fillEmptyLoanFields = async (id: string, existing: Parameters<typeof toLoanFill>[1], raw: unknown) => {
  const fill = toLoanFill(raw, existing);
  await Promise.all(Object.entries(fill).map(([field, value]) => prisma.loan.updateMany({ where: { id, [field]: null }, data: { [field]: value } })));
};

// The loan as the LMS reports it right now (terms, dues and the EMI schedule). Read-only; our own data is never changed. A case outside the caller's scope is a 404
// (not 403) so its existence is not leaked; the scope is checked from the database before the LMS is ever called.
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const loan = await prisma.loan.findFirst({ where: { AND: [{ id }, loanScopeWhere(auth.user)] }, select: { agreementNo: true, financeId: true, loanAmount: true, tenureMonths: true, roi: true, disbursedOn: true, totalPaid: true, customer: { select: { mobilePrimary: true } } },
  });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });

  try {
    const raw = await fetchLmsLoan(loan.financeId, loan.agreementNo, loan.customer.mobilePrimary);
    // The fetch is already paid for, so use it to fill this loan's empty columns (never overwriting a value). A failed save must not hide the statement.
    await fillEmptyLoanFields(id, loan, raw).catch((error) => console.error("LMS loan fill failed:", error instanceof Error ? error.message : error));
    const statement = toLmsStatement(raw, todayIst());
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
