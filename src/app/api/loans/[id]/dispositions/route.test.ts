import { beforeEach, expect, mock, test } from "bun:test";
import { addDays, todayIst } from "@/lib/dates";

// Pending calls the fake database knows about; the route's lookup filters them by agent and (optionally) loan like Prisma would.
let pendingCalls: { id: string; loanId: string; agentId: string }[] = [];
const createdData: Record<string, unknown>[] = [];
const notified: Record<string, unknown>[] = [];
// PTP instalments and Loan updates written by the route.
const savedInstalments: Record<string, unknown>[] = [];
const loanUpdates: Record<string, unknown>[] = [];

mock.module("@/lib/auth", () => ({
  requireUser: async () => ({ user: { id: "agent1", name: "Asha", role: "AGENT" } }),
  loanScopeWhere: () => ({}),
  ownCaseWhere: () => ({}),
}));
// Questions the fake database knows about (id -> text); the route only accepts active ones. Saved answers are collected here.
let activeQuestions: { id: string; text: string; category: string }[] = [];
const savedAnswers: Record<string, unknown>[] = [];
const tx = {
  customerQuestion: {
    findMany: async ({ where }: { where: { id: { in: string[] } } }) => activeQuestions.filter((q) => where.id.in.includes(q.id)),
  },
  ptpInstalment: { createMany: async ({ data }: { data: Record<string, unknown>[] }) => (savedInstalments.push(...data), { count: data.length }) },
  interactionResponse: { createMany: async ({ data }: { data: Record<string, unknown>[] }) => (savedAnswers.push(...data), { count: data.length }) },
  loan: {
    findFirst: async () => ({ status: "ACTIVE", notReachableCount: 0, fieldVisitFlag: false, escalatedAt: null, overdueAmount: { toNumber: () => 10000 } }),
    update: async ({ data }: { data: Record<string, unknown> }) => (loanUpdates.push(data), {}),
  },
  call: {
    findFirst: async ({ where }: { where: { agentId: string; loanId?: string } }) =>
      pendingCalls.find((c) => c.agentId === where.agentId && (!where.loanId || c.loanId === where.loanId)) ?? null,
  },
  user: { findUnique: async () => ({ reportsToId: "manager1" }) },
  notification: { createMany: async ({ data }: { data: Record<string, unknown>[] }) => (notified.push(...data), { count: data.length }) },
  disposition: {
    create: async ({ data }: { data: Record<string, unknown> }) => {
      createdData.push(data);
      return { id: "d1", outcome: data.outcome, ptpDate: null, ptpAmount: null, paidAmount: null, nextFollowUpOn: null, remarks: null, createdAt: new Date(), callId: data.callId };
    },
  },
};
mock.module("@/lib/prisma", () => ({ prisma: { appSetting: { findUnique: async () => null }, $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } }));
const { POST } = await import("./route");

const save = async (loanId: string) =>
  (await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ outcome: "WRONG_NUMBER", remarks: "Not the customer" }) }), { params: Promise.resolve({ id: loanId }) })) as Response;

beforeEach(() => {
  activeQuestions = [];
  savedAnswers.length = 0;
  pendingCalls = [];
  createdData.length = 0;
  notified.length = 0;
  savedInstalments.length = 0;
  loanUpdates.length = 0;
});

test("the agent's pending call on this case is linked to the outcome", async () => {
  pendingCalls = [{ id: "call1", loanId: "L1", agentId: "agent1" }];
  const res = await save("L1");
  expect(res.status).toBe(201);
  expect(createdData[0].callId).toBe("call1");
  expect((await res.json()).effects.callLinked).toBe(true);
});

test("a pending call on a different case is not linked", async () => {
  pendingCalls = [{ id: "call2", loanId: "L2", agentId: "agent1" }];
  const res = await save("L1");
  expect(createdData[0].callId).toBeNull();
  expect((await res.json()).effects.callLinked).toBe(false);
});

test("an outcome with no call at all still saves", async () => {
  expect((await save("L1")).status).toBe(201);
  expect(createdData[0].callId).toBeNull();
});

test("a refused / dispute outcome notifies the agent's manager in the same transaction; other outcomes notify nobody", async () => {
  const refused = await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ outcome: "REFUSED_DISPUTE", remarks: "Disputes charges" }) }), { params: Promise.resolve({ id: "L1" }) });
  expect(refused?.status).toBe(201);
  expect(notified).toHaveLength(1);
  expect(notified[0]).toMatchObject({ userId: "manager1", type: "ESCALATION", entityId: "L1" });
  notified.length = 0;
  expect((await save("L1")).status).toBe(201); // WRONG_NUMBER
  expect(notified).toHaveLength(0);
});

const post = async (body: unknown) => (await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ remarks: "Spoke to the customer", ...(body as object) }) }), { params: Promise.resolve({ id: "L1" }) })) as Response;

test("customer answers are saved with the question text copied from the database, not from the client", async () => {
  activeQuestions = [{ id: "q1", text: "Why is your payment delayed?", category: "PAYMENT_DELAY_REASON" }];
  const res = await post({ outcome: "NOT_INTERESTED", questionText: "forged", responses: [{ questionId: "q1", response: "Facing financial difficulties", remarks: "Sounded sure" }] });
  expect(res.status).toBe(201);
  expect(savedAnswers).toEqual([
    { dispositionId: "d1", questionId: "q1", questionText: "Why is your payment delayed?", category: "PAYMENT_DELAY_REASON", response: "Facing financial difficulties", remarks: "Sounded sure", sortOrder: 0 },
  ]);
  expect((await res.json()).effects.answers).toBe(1);
});

test("an answer to a question that is no longer active is refused and nothing is saved", async () => {
  const res = await post({ outcome: "NOT_INTERESTED", responses: [{ questionId: "gone", response: "x" }] });
  expect(res.status).toBe(422);
  expect(createdData).toHaveLength(0);
  expect(savedAnswers).toHaveLength(0);
});

test("a part payment stores what is still unpaid and the follow-up date the agent chose", async () => {
  const res = await post({ outcome: "PART_PAID", paidAmount: 4000, paymentDate: "2020-01-01", nextFollowUpOn: "2099-01-01" });
  expect(res.status).toBe(201);
  expect(createdData[0]).toMatchObject({ outcome: "PART_PAID", paidAmount: 4000, remainingAmount: 6000 });
});

test("no outcome detail and an interaction with no answers still saves", async () => {
  const res = await post({ outcome: "NOT_REACHABLE", outcomeDetail: "BUSY" });
  expect(res.status).toBe(201);
  expect(createdData[0]).toMatchObject({ outcomeDetail: "BUSY" });
  expect(savedAnswers).toHaveLength(0);
});

test("a PTP with two dates saves one instalment per date, the summary on the Disposition and the earliest date as the next follow-up", async () => {
  const d1 = addDays(todayIst(), 1);
  const d2 = addDays(todayIst(), 2);
  const res = await post({ outcome: "PTP", remarks: "Will pay in two parts", ptpPlan: [{ date: d2, amount: 3000 }, { date: d1, amount: 2000 }] });
  expect(res.status).toBe(201);
  expect(createdData[0]).toMatchObject({ ptpAmount: 5000 });
  expect((createdData[0].ptpDate as Date).toISOString().slice(0, 10)).toBe(d1);
  expect(savedInstalments.map((r) => [(r.dueOn as Date).toISOString().slice(0, 10), r.amount, r.sortOrder])).toEqual([
    [d1, 2000, 0],
    [d2, 3000, 1],
  ]);
  expect(loanUpdates[0].nextFollowUpOn).toEqual(new Date(`${d1}T00:00:00.000Z`));
  const body = await res.json();
  expect(body.disposition.ptpInstalments).toEqual([
    { date: d1, amount: 2000 },
    { date: d2, amount: 3000 },
  ]);
});

test("an old single-date PTP is saved as a one-row plan", async () => {
  const d = addDays(todayIst(), 3);
  expect((await post({ outcome: "PTP", remarks: "x", ptpDate: d, ptpAmount: 700 })).status).toBe(201);
  expect(savedInstalments).toHaveLength(1);
  expect(savedInstalments[0]).toMatchObject({ amount: 700, sortOrder: 0 });
});

test("a PTP plan with a repeated or past date is rejected before anything is written", async () => {
  const d = addDays(todayIst(), 1);
  expect((await post({ outcome: "PTP", remarks: "x", ptpPlan: [{ date: d, amount: 1 }, { date: d, amount: 2 }] })).status).toBe(400);
  expect((await post({ outcome: "PTP", remarks: "x", ptpPlan: [{ date: addDays(todayIst(), -1), amount: 1 }] })).status).toBe(400);
  expect(createdData).toHaveLength(0);
});

test("a voice note is saved on the Disposition and copied to the Loan; an outcome without one leaves the Loan alone", async () => {
  expect((await post({ outcome: "NOT_INTERESTED", remarks: "x", voiceSource: "RETAILER", voiceNote: "Customer shifted shops" })).status).toBe(201);
  expect(createdData[0]).toMatchObject({ voiceSource: "RETAILER", voiceNote: "Customer shifted shops" });
  expect(loanUpdates[0]).toMatchObject({ lastVoiceSource: "RETAILER", lastVoiceNote: "Customer shifted shops" });
  expect(loanUpdates[0].lastVoiceAt).toBeInstanceOf(Date);
  createdData.length = 0;
  loanUpdates.length = 0;
  expect((await save("L1")).status).toBe(201);
  expect(createdData[0]).toMatchObject({ voiceSource: null, voiceNote: null });
  expect(loanUpdates[0]).not.toHaveProperty("lastVoiceSource");
});

test("a voice source without a note (or the reverse) is a 400", async () => {
  expect((await post({ outcome: "NOT_INTERESTED", remarks: "x", voiceSource: "CUSTOMER" })).status).toBe(400);
  expect((await post({ outcome: "NOT_INTERESTED", remarks: "x", voiceNote: "hello" })).status).toBe(400);
});
