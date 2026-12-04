import { NextResponse } from "next/server";
import { loanScopeWhere, requireUser } from "@/lib/auth";
import { getLmsCustomerById } from "@/lib/lms/client";
import { LmsError } from "@/lib/lms/errors";
import { lmsFailureResponse } from "@/lib/lms/failures";
import { toLmsCustomer, primaryCustomerId } from "@/lib/lms/map-customer";
import { fetchLmsLoan } from "@/lib/lms/lookup";
import { prisma } from "@/lib/prisma";
import type { LmsCustomerResponse } from "@/features/cases/types";

// The case's customer as the LMS holds them (contact numbers, email, address). Read-only; our own data is never changed. The LMS loan is looked up first to learn
// the customer id (it shares that call with the statement route), then the customer is fetched. A case outside the caller's scope is a 404 (not 403) so its
// existence is not leaked; the scope is checked from the database before the LMS is ever called.
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "AGENT", "CALLER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const loan = await prisma.loan.findFirst({
    where: { AND: [{ id }, loanScopeWhere(auth.user)] },
    select: { agreementNo: true, financeId: true, customer: { select: { mobilePrimary: true } } },
  });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });

  try {
    const lmsLoan = await fetchLmsLoan(loan.financeId, loan.agreementNo, loan.customer.mobilePrimary);
    const customerId = primaryCustomerId(lmsLoan);
    if (customerId === null) throw new LmsError("NOT_FOUND", "The LMS loan lists no customer");
    const customer = toLmsCustomer(await getLmsCustomerById(customerId));
    const body: LmsCustomerResponse = { customer, fetchedAt: new Date().toISOString() };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return lmsFailureResponse(error);
  }
};
