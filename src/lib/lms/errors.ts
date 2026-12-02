// Why a call to the LMS failed; the route turns each code into an HTTP status and a message the UI can show.
export type LmsErrorCode = "NOT_CONFIGURED" | "AUTH" | "NOT_FOUND" | "UNAVAILABLE";

// Error thrown by the LMS client. Kept in its own file so tests can mock the client without losing this class.
export class LmsError extends Error {
  code: LmsErrorCode;

  constructor(code: LmsErrorCode, message: string) {
    super(message);
    this.name = "LmsError";
    this.code = code;
  }
}
