import { LmsError } from "./errors";

// How long to wait for the LMS before giving up, so a slow LMS never hangs a case page.
const TIMEOUT_MS = 10_000;

// The LMS answers an unknown agreement number with HTTP 500 and this text instead of a 404.
const NOT_FOUND_TEXT = "Sequence contains no elements";

// Reads the LMS address and credentials from the environment (server only, never sent to the browser); throws NOT_CONFIGURED when either is missing.
export const lmsConfig = () => {
  const baseUrl = process.env.LMS_BASE_URL?.replace(/\/+$/, "");
  const authorization = process.env.LMS_AUTHORIZATION;
  if (!baseUrl || !authorization) throw new LmsError("NOT_CONFIGURED", "LMS_BASE_URL or LMS_AUTHORIZATION is not set");
  return { baseUrl, authorization };
};

// Fetches one loan from the LMS by our own agreement number (e.g. "CDL0000012153"). Server only: the credentials in the environment never reach the browser.
// Returns the raw LMS JSON; lib/lms/map-loan.ts turns it into what the UI needs.
export const getLmsLoanByAgreementNo = async (agreementNo: string): Promise<unknown> => {
  const { baseUrl, authorization } = lmsConfig();

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api/Loan/GetLoanAgreementNoAsync?strAgreementNo=${encodeURIComponent(agreementNo)}`, {
      headers: { Authorization: authorization, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new LmsError("UNAVAILABLE", "The LMS did not respond");
  }

  if (res.status === 401 || res.status === 403) throw new LmsError("AUTH", "The LMS rejected our credentials");
  if (res.status === 404) throw new LmsError("NOT_FOUND", "Loan not found in the LMS");
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (text.includes(NOT_FOUND_TEXT)) throw new LmsError("NOT_FOUND", "Loan not found in the LMS");
    throw new LmsError("UNAVAILABLE", `The LMS returned ${res.status}`);
  }

  const body: unknown = await res.json().catch(() => null);
  if (!body || typeof body !== "object" || !("FinanceId" in body)) throw new LmsError("NOT_FOUND", "Loan not found in the LMS");
  return body;
};

// Fetches one loan from the LMS by its LMS finance id (the number Customer Dedupe returns). Same failure mapping as the agreement-number lookup.
export const getLmsLoanByFinanceId = async (financeId: number): Promise<unknown> => {
  const { baseUrl, authorization } = lmsConfig();

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api/Loan/GetLoanByIdAsync/${encodeURIComponent(String(financeId))}`, {
      headers: { Authorization: authorization, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new LmsError("UNAVAILABLE", "The LMS did not respond");
  }

  if (res.status === 401 || res.status === 403) throw new LmsError("AUTH", "The LMS rejected our credentials");
  if (res.status === 404) throw new LmsError("NOT_FOUND", "Loan not found in the LMS");
  if (!res.ok) throw new LmsError("UNAVAILABLE", `The LMS returned ${res.status}`);

  const body: unknown = await res.json().catch(() => null);
  if (!body || typeof body !== "object" || !("FinanceId" in body)) throw new LmsError("NOT_FOUND", "Loan not found in the LMS");
  return body;
};

// Fetches one customer's profile from the LMS (name, mobile numbers, email, address) by LMS customer id. Server only. Returns the raw LMS JSON;
// lib/lms/map-customer.ts turns it into what the UI needs.
export const getLmsCustomerById = async (customerId: number): Promise<unknown> => {
  const { baseUrl, authorization } = lmsConfig();

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api/Customer/GetCustomerSearch?CustomerId=${encodeURIComponent(String(customerId))}`, {
      headers: { Authorization: authorization, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new LmsError("UNAVAILABLE", "The LMS did not respond");
  }

  if (res.status === 401 || res.status === 403) throw new LmsError("AUTH", "The LMS rejected our credentials");
  if (res.status === 404) throw new LmsError("NOT_FOUND", "Customer not found in the LMS");
  if (!res.ok) throw new LmsError("UNAVAILABLE", `The LMS returned ${res.status}`);

  const body: unknown = await res.json().catch(() => null);
  if (!body || typeof body !== "object" || !("CustomerId" in body)) throw new LmsError("NOT_FOUND", "Customer not found in the LMS");
  return body;
};

// What we read from a Customer Dedupe answer: the customer's loans, each with its LMS finance id and status.
type DedupeAnswer = { status?: string; financeDetails?: { financeId?: number; financeStatus?: string }[] };

// Finds the customer's loan in the LMS by mobile number (Customer Dedupe -> finance id -> Get Loan), for cases whose agreement number the LMS does not know.
// A customer with several loans gets the open one (else the first). Server only. NOT_FOUND when the LMS has no customer for the number.
export const getLmsLoanByMobile = async (mobile: string): Promise<unknown> => {
  const { baseUrl, authorization } = lmsConfig();
  const digits = mobile.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) throw new LmsError("NOT_FOUND", "No valid mobile number to look up");

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api/Customer/CustomerDedupe`, {
      method: "POST",
      headers: { Authorization: authorization, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ kYCIndividualDoc: "ContactNumber", DocumentIdNo: digits }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new LmsError("UNAVAILABLE", "The LMS did not respond");
  }

  if (res.status === 401 || res.status === 403) throw new LmsError("AUTH", "The LMS rejected our credentials");
  if (!res.ok) throw new LmsError("UNAVAILABLE", `The LMS returned ${res.status}`);

  // The LMS answers HTTP 200 even for "no records" (status FAILED, errorCode 207).
  const answer = (await res.json().catch(() => null)) as DedupeAnswer | null;
  const loans = answer?.status === "SUCCESS" ? (answer.financeDetails ?? []).filter((l) => typeof l.financeId === "number") : [];
  const pick = loans.find((l) => l.financeStatus === "Open") ?? loans[0];
  if (!pick?.financeId) throw new LmsError("NOT_FOUND", "Customer not found in the LMS");
  return getLmsLoanByFinanceId(pick.financeId);
};
