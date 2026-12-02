import { NextResponse } from "next/server";
import { LmsError, type LmsErrorCode } from "./errors";

// HTTP status and a plain message for each way an LMS call can fail.
const FAILURES: Record<LmsErrorCode, { status: number; error: string }> = {
  NOT_FOUND: { status: 404, error: "The LMS has no such record." },
  AUTH: { status: 502, error: "The LMS sign-in has expired. Ask an Admin to update the LMS credentials." },
  NOT_CONFIGURED: { status: 503, error: "The LMS connection is not set up yet." },
  UNAVAILABLE: { status: 502, error: "The LMS is not responding. Try again in a moment." },
};

// Turns an LmsError into the matching JSON error response; any other error is rethrown.
export const lmsFailureResponse = (error: unknown) => {
  if (!(error instanceof LmsError)) throw error;
  const { status, error: message } = FAILURES[error.code];
  return NextResponse.json({ error: message }, { status });
};
