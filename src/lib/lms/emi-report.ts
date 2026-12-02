import { lmsConfig } from "./client";
import { LmsError } from "./errors";

// One line of a loan's repayment schedule in the report.
export type EmiScheduleRow = {
  InstallmentNo: number;
  DueDate: string; // "2026-06-15T00:00:00"
  EMIAmount: number;
  PaymentStatus: string;
  PaidAmount: number;
  PendingAmount: number;
  PaymentDate: string | null;
};

// One loan's line in the LMS "detailed EMI due" report.
export type EmiDueRow = {
  FinanceId: number;
  AgreementNo: string;
  CustomerName?: string;
  DueCount: number;
  DueAmount: number | string; // the LMS sends this one as text, e.g. "13"
  LPC: number;
  VASDue: number;
  EMIAmount: number;
  RepaymentSchedules?: EmiScheduleRow[];
};

// What asking for a report's data gives back: still being built by the LMS batch job, or the rows.
export type EmiReportResult = { state: "PENDING"; jobState: string } | { state: "READY"; rows: EmiDueRow[] };

// The report is ~10 MB, so it gets a longer wait than a single-loan lookup.
const REQUEST_TIMEOUT_MS = 20_000;
const DOWNLOAD_TIMEOUT_MS = 300_000; // the report is ~10 MB, so the download gets 5 minutes

// While the batch job is not finished the LMS answers HTTP 500 with this text (e.g. "Batch Job is in Running state").
const JOB_STATE = /Batch Job is in (\w+) state/i;

// Calls the LMS and maps network problems and rejected credentials onto LmsError; returns the raw response otherwise.
const call = async (path: string, init: RequestInit, timeoutMs: number) => {
  const { baseUrl, authorization } = lmsConfig();
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: { Authorization: authorization, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new LmsError("UNAVAILABLE", "The LMS did not respond");
  }
  if (res.status === 401 || res.status === 403) throw new LmsError("AUTH", "The LMS rejected our credentials");
  return res;
};

// Asks the LMS to build the EMI due report for a day ("yyyy-MM-dd"). Each call starts a new batch job on the LMS, so call it once and keep the id.
// ProductTypeId is a fixed 0 per the LMS document.
export const requestEmiDueReport = async (date: string): Promise<number> => {
  const res = await call("/api/Report/detailedLoanEMIDue", { method: "POST", body: JSON.stringify({ ProductTypeId: 0, Date: date }) }, REQUEST_TIMEOUT_MS);
  if (!res.ok) throw new LmsError("UNAVAILABLE", `The LMS returned ${res.status}`);
  const body: unknown = await res.json().catch(() => null);
  const id = body && typeof body === "object" && "RequestId" in body ? Number((body as { RequestId: unknown }).RequestId) : NaN;
  if (!Number.isInteger(id)) throw new LmsError("UNAVAILABLE", "The LMS did not return a request id");
  return id;
};

// Reads a report by the id from requestEmiDueReport: PENDING while the batch job runs, READY with every loan's row once it has finished.
export const getEmiDueReport = async (requestId: number): Promise<EmiReportResult> => {
  const res = await call(`/api/Report/GetdetailedEMIDueStatus?RequestId=${encodeURIComponent(String(requestId))}`, {}, DOWNLOAD_TIMEOUT_MS);
  if (!res.ok) {
    const state = JOB_STATE.exec(await res.text().catch(() => ""))?.[1];
    if (state && /^(pending|running)$/i.test(state)) return { state: "PENDING", jobState: state };
    if (res.status === 404) throw new LmsError("NOT_FOUND", "Report request not found in the LMS");
    throw new LmsError("UNAVAILABLE", state ? `The LMS report job is ${state}` : `The LMS returned ${res.status}`);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!Array.isArray(body)) throw new LmsError("UNAVAILABLE", "The LMS returned an unexpected report");
  return { state: "READY", rows: body as EmiDueRow[] };
};
