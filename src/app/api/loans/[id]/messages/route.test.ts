import { beforeEach, expect, mock, test } from "bun:test";

// The fake database: one loan, one template, and the logs the route writes.
let loan: Record<string, unknown> | null;
let template: Record<string, unknown> | null;
const logs: Record<string, unknown>[] = [];
const audits: unknown[][] = [];

mock.module("@/lib/auth", () => ({ requireUser: async () => ({ user: { id: "agent1", name: "Asha", role: "CALLER" } }) }));
mock.module("@/lib/audit", () => ({ logAudit: async (...args: unknown[]) => void audits.push(args) }));
mock.module("@/lib/lms/client", () => ({
  getLmsLoanByAgreementNo: async () => {
    throw new Error("LMS down");
  },
}));
mock.module("@/lib/prisma", () => ({
  prisma: {
    loan: { findFirst: async () => loan },
    messageTemplate: { findUnique: async () => template },
    messageLog: { create: async ({ data }: { data: Record<string, unknown> }) => (logs.push(data), { id: "m1", createdAt: new Date("2026-12-03T10:00:00Z"), ...data }) },
  },
}));
const { GET, POST } = await import("./route");

const ctx = { params: Promise.resolve({ id: "L1" }) };
const send = async (templateId = "t1") => (await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ templateId }) }), ctx)) as Response;

beforeEach(() => {
  logs.length = 0;
  audits.length = 0;
  template = { id: "t1", name: "Reminder", body: "Hi {name}, {amount} is due on {agreementNo}.", active: true };
  loan = {
    agreementNo: "MFL1",
    status: "ACTIVE",
    overdueAmount: { toNumber: () => 5212 },
    oldestOverdueOn: null,
    customer: { name: "Ravi", mobilePrimary: "9812345621", mobileAlt: null, doNotCall: false },
    dispositions: [],
  };
});

test("fills the template (imported amount when the LMS is down), logs it and returns a wa.me link", async () => {
  const res = await send();
  expect(res.status).toBe(201);
  const body = await res.json();
  expect(body.url).toBe(`https://wa.me/919812345621?text=${encodeURIComponent("Hi Ravi, ₹5,212 is due on MFL1.")}`);
  expect(logs[0]).toMatchObject({ loanId: "L1", templateId: "t1", agentId: "agent1", channel: "WHATSAPP", text: "Hi Ravi, ₹5,212 is due on MFL1." });
  expect(audits).toHaveLength(1);
  expect(JSON.stringify(body.message)).not.toContain("9812345621");
});

test("a case that is not the caller's is a 404", async () => {
  loan = null;
  expect((await send()).status).toBe(404);
  expect(logs).toHaveLength(0);
});

test("closed loans and do-not-call customers are refused", async () => {
  loan = { ...loan, status: "CLOSED" };
  expect((await send()).status).toBe(409);
  loan = { ...loan, status: "ACTIVE", customer: { name: "Ravi", mobilePrimary: "9812345621", mobileAlt: null, doNotCall: true } };
  expect((await send()).status).toBe(409);
  expect(logs).toHaveLength(0);
});

test("an inactive or missing template is a 404; a placeholder with no value blocks sending", async () => {
  template = { ...template, active: false };
  expect((await send()).status).toBe(404);
  template = { id: "t1", name: "Promise", body: "Pay by {ptpDate}", active: true };
  expect((await send()).status).toBe(409);
  expect(logs).toHaveLength(0);
});

test("the preview fills the text but never sends or logs", async () => {
  const res = (await GET(new Request("http://x?templateId=t1"), ctx)) as Response;
  expect(await res.json()).toMatchObject({ text: "Hi Ravi, ₹5,212 is due on MFL1.", canSend: true, problem: null });
  expect(logs).toHaveLength(0);
});
