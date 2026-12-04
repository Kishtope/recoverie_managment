import { beforeEach, expect, mock, test } from "bun:test";

// The sync engine is faked: what matters here is how the route answers each outcome of starting a run.
class SyncBusyError extends Error {}
class SyncAlreadyDoneError extends Error {}
let startResult: "ok" | "busy" | "done" = "ok";

mock.module("@/lib/lms/emi-due-sync", () => ({
  SyncBusyError,
  SyncAlreadyDoneError,
  startEmiDueSync: async () => {
    if (startResult === "busy") throw new SyncBusyError("busy");
    if (startResult === "done") throw new SyncAlreadyDoneError("A sync already finished within the last hour.");
    return { id: "run1", triggeredBy: "CRON" };
  },
  finishEmiDueSync: async () => {},
}));
// `after` needs a request scope; run the callback straight away instead.
mock.module("next/server", () => ({
  after: (fn: () => unknown) => void fn(),
  NextResponse: { json: (body: unknown, init?: { status?: number }) => new Response(JSON.stringify(body), { status: init?.status ?? 200 }) },
}));
process.env.CRON_SECRET = "s3cret";
const { POST } = await import("./route");

const call = (secret?: string) => POST(new Request("http://x/api/cases/sync/cron", { method: "POST", headers: secret ? { "x-cron-secret": secret } : {} }));

beforeEach(() => {
  startResult = "ok";
});

test("rejects a missing or wrong secret", async () => {
  expect((await call()).status).toBe(401);
  expect((await call("nope")).status).toBe(401);
});

test("starts the sync and answers 202", async () => {
  expect((await call("s3cret")).status).toBe(202);
});

test("answers 200 skipped when a sync finished within the last hour", async () => {
  startResult = "done";
  const res = await call("s3cret");
  expect(res.status).toBe(200);
  expect((await res.json()).skipped).toBe(true);
});

test("answers 409 while another sync is running", async () => {
  startResult = "busy";
  expect((await call("s3cret")).status).toBe(409);
});
