import { getLmsLoanByAgreementNo, getLmsLoanByFinanceId, getLmsLoanByMobile } from "./client";
import { LmsError } from "./errors";

// Whether an error means "the LMS does not know this loan" (the only failure that moves on to the next lookup).
const notFound = (error: unknown) => error instanceof LmsError && error.code === "NOT_FOUND";

// Looks the loan up by its LMS finance id when we hold it, else by agreement number; when the LMS does not know the loan, falls back to finding the
// customer's loan by mobile (Customer Dedupe). Only a NOT_FOUND moves on to the next lookup.
const lookupLmsLoan = async (financeId: number | null, agreementNo: string, mobile: string | null) => {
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

// Loans being fetched right now (or fetched a moment ago), by agreement number. The case page asks for the LMS statement and the LMS customer at the same
// moment and both need this loan, so they share one LMS call instead of making two.
const recent = new Map<string, Promise<unknown>>();

// How long a finished lookup is shared before the next request fetches fresh data.
const SHARE_MS = 10_000;

// Same as lookupLmsLoan, but concurrent / back-to-back callers for the same loan share one LMS call. A failed lookup is never kept.
export const fetchLmsLoan = (financeId: number | null, agreementNo: string, mobile: string | null): Promise<unknown> => {
  const existing = recent.get(agreementNo);
  if (existing) return existing;
  const pending = lookupLmsLoan(financeId, agreementNo, mobile);
  recent.set(agreementNo, pending);
  pending.then(
    () => setTimeout(() => recent.delete(agreementNo), SHARE_MS),
    () => recent.delete(agreementNo),
  );
  return pending;
};
