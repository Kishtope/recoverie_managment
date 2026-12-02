import { afterEach, beforeEach, expect, test } from "bun:test";
import { getEmiDueReport, requestEmiDueReport } from "./emi-report";

const realFetch = globalThis.fetch;
let reply: Response;
let seen: { url: string; init?: RequestInit } | null = null;

beforeEach(() => {
  process.env.LMS_BASE_URL = "https://lms.test/";
  process.env.LMS_AUTHORIZATION = "amx test";
  seen = null;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    seen = { url, init };
    return reply;
  }) as unknown as typeof fetch;
});
afterEach(() => void (globalThis.fetch = realFetch));

test("requesting a report posts the fixed product type and the date, and returns the request id", async () => {
  reply = Response.json({ RequestId: 328 });
  expect(await requestEmiDueReport("2026-12-01")).toBe(328);
  expect(seen?.url).toBe("https://lms.test/api/Report/detailedLoanEMIDue");
  expect(JSON.parse(String(seen?.init?.body))).toEqual({ ProductTypeId: 0, Date: "2026-12-01" });
});

test("a report still being built is PENDING, not an error", async () => {
  reply = new Response("Batch Job is in Running state", { status: 500 });
  expect(await getEmiDueReport(329)).toEqual({ state: "PENDING", jobState: "Running" });
});

test("a finished report returns its rows", async () => {
  reply = Response.json([{ FinanceId: 1, AgreementNo: "A1" }]);
  const result = await getEmiDueReport(328);
  expect(result.state === "READY" && result.rows.length).toBe(1);
});

test("a failed batch job and rejected credentials are errors", async () => {
  reply = new Response("Batch Job is in Failed state", { status: 500 });
  await expect(getEmiDueReport(1)).rejects.toMatchObject({ code: "UNAVAILABLE" });
  reply = new Response("", { status: 401 });
  await expect(getEmiDueReport(1)).rejects.toMatchObject({ code: "AUTH" });
});
