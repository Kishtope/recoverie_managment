// A provider refusal the agent can act on; the start route shows `message` with `status` instead of a generic 502.
export class TelephonyError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "TelephonyError";
  }
}
