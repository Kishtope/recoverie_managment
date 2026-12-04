import { expect, test } from "bun:test";
import { callPerformance } from "./calls";
import { collectionStatus, dailyCollection, dpdBreakdown, outcomeBreakdown, summarizeLoans, userWiseRows, type PeriodLoanRow } from "./loans";
import { classifyPtp, classifyPtpPlan, ptpInstalmentsOf } from "./ptp";

const row = (over: Partial<PeriodLoanRow>): PeriodLoanRow => ({ loanId: "l", agentId: "a1", overdue: 1000, dpd: 10, outcomes: [], ptp: null, collected: 0, ...over });

test("every loan lands in exactly one status, and spoke + notSpoke + pending = cases", () => {
  const rows = [
    row({ outcomes: ["PAID"], collected: 1000 }),
    row({ outcomes: ["NOT_REACHABLE", "PART_PAID"], collected: 400 }), // earlier miss, latest part paid: counts as spoke
    row({ outcomes: ["PTP"], ptp: "upcoming" }),
    row({ outcomes: ["NOT_REACHABLE", "WRONG_NUMBER"] }), // never spoke
    row({ outcomes: ["REFUSED_DISPUTE"] }),
    row({ outcomes: [] }), // pending
    row({ outcomes: ["CALLBACK"] }),
  ];
  const s = summarizeLoans(rows);
  expect(s.cases).toBe(7);
  expect(s.paid + s.partPaid + s.ptp.total + s.callback + s.notReachableOrRefused + s.pending).toBe(7);
  expect(s).toMatchObject({ paid: 1, partPaid: 1, callback: 1, pending: 1, notReachableOrRefused: 2, spoke: 5, notSpoke: 1 });
  expect(s.spoke + s.notSpoke + s.pending).toBe(7); // 5 + 1 + 1 (refused counts as spoke: they talked)
  expect(s.ptp).toEqual({ total: 1, upcoming: 1, kept: 0, broken: 0 });
});

test("collection % is collected / due to one decimal, and null when nothing is due", () => {
  expect(summarizeLoans([row({ overdue: 3000, collected: 1000 })]).collectionPct).toBe(33.3);
  expect(summarizeLoans([row({ overdue: 0, collected: 500 })]).collectionPct).toBeNull();
  expect(summarizeLoans([]).collectionPct).toBeNull();
});

test("user-wise rows group by agent, add up to the summary, and pending amount never goes negative", () => {
  const rows = [
    row({ agentId: "a1", overdue: 1000, collected: 1500, outcomes: ["PAID"] }),
    row({ agentId: "a1", overdue: 2000, collected: 0, outcomes: [] }),
    row({ agentId: "a2", overdue: 500, collected: 100, outcomes: ["PTP"], ptp: "broken" }),
  ];
  const users = userWiseRows(rows);
  expect(users.map((u) => u.agentId)).toEqual(["a1", "a2"]); // biggest collected first
  expect(users[0]).toMatchObject({ allocated: 2, paid: 1, pending: 1, dueAmount: 3000, collected: 1500, pendingAmount: 1500 });
  expect(userWiseRows([row({ overdue: 100, collected: 900 })])[0].pendingAmount).toBe(0);
  expect(users.reduce((n, u) => n + u.allocated, 0)).toBe(summarizeLoans(rows).cases);
});

test("outcome and DPD breakdowns keep every loan and every bucket", () => {
  const rows = [row({ outcomes: ["PAID"], dpd: 95 }), row({ outcomes: [], dpd: null }), row({ outcomes: ["PAID"], dpd: 5 })];
  expect(outcomeBreakdown(rows)).toEqual([{ outcome: "PAID", count: 2 }, { outcome: "PENDING", count: 1 }]);
  const dpd = dpdBreakdown(rows);
  expect(dpd).toHaveLength(5);
  expect(dpd.find((b) => b.bucket === "90+")).toMatchObject({ cases: 1, dueAmount: 1000 });
  expect(dpd.reduce((n, b) => n + b.cases, 0)).toBe(3);
});

test("daily collection has one point per day with gaps as 0", () => {
  const out = dailyCollection([{ day: "2026-11-02", amount: 100 }, { day: "2026-11-02", amount: 50 }], { from: "2026-11-01", to: "2026-11-03" });
  expect(out).toEqual([{ day: "2026-11-01", amount: 0 }, { day: "2026-11-02", amount: 150 }, { day: "2026-11-03", amount: 0 }]);
});

test("PTP: kept needs the full promised amount inside the window; broken only after the grace days pass", () => {
  const base = { ptpDate: "2026-11-10", ptpAmount: 5000, graceDays: 2, today: "2026-11-11", paidInWindow: 0 };
  expect(classifyPtp({ ...base, paidInWindow: 5000 })).toBe("kept");
  expect(classifyPtp({ ...base, paidInWindow: 4999 })).toBe("upcoming"); // partial payment, grace not over
  expect(classifyPtp({ ...base, today: "2026-11-12" })).toBe("upcoming"); // last grace day
  expect(classifyPtp({ ...base, today: "2026-11-13" })).toBe("broken");
  expect(classifyPtp({ ...base, today: "2026-11-13", paidInWindow: 2000 })).toBe("broken"); // partial is not kept
  expect(classifyPtp({ ...base, ptpAmount: null, paidInWindow: 1 })).toBe("kept");
});

test("call performance: ringing calls are ignored, talk time averages connected calls, callback % uses inbound missed", () => {
  const out = callPerformance([
    { direction: "OUTBOUND", status: "CONNECTED", durationSec: 60, callbackResolvedAt: null },
    { direction: "OUTBOUND", status: "CONNECTED", durationSec: 180, callbackResolvedAt: null },
    { direction: "OUTBOUND", status: "MISSED", durationSec: null, callbackResolvedAt: null },
    { direction: "OUTBOUND", status: "FAILED", durationSec: null, callbackResolvedAt: null },
    { direction: "OUTBOUND", status: "INITIATED", durationSec: null, callbackResolvedAt: null },
    { direction: "INBOUND", status: "MISSED", durationSec: null, callbackResolvedAt: new Date() },
    { direction: "INBOUND", status: "MISSED", durationSec: null, callbackResolvedAt: null },
  ]);
  expect(out).toMatchObject({ calls: 4, connected: 2, missed: 1, failed: 1, avgTalkSec: 120, inboundMissed: 2, calledBack: 1, callbackPct: 50 });
  expect(callPerformance([])).toMatchObject({ calls: 0, avgTalkSec: null, callbackPct: null });
});

test("classifyPtpPlan: one instalment behaves like classifyPtp", () => {
  const base = { instalments: [{ date: "2026-11-10", amount: 5000 }], graceDays: 2, today: "2026-11-11", madeOn: "2026-11-08" };
  expect(classifyPtpPlan({ ...base, payments: [{ day: "2026-11-10", amount: 5000 }] })).toBe("kept");
  expect(classifyPtpPlan({ ...base, payments: [{ day: "2026-11-10", amount: 4999 }] })).toBe("upcoming");
  expect(classifyPtpPlan({ ...base, today: "2026-11-13", payments: [{ day: "2026-11-10", amount: 2000 }] })).toBe("broken");
  expect(classifyPtpPlan({ ...base, payments: [{ day: "2026-11-07", amount: 5000 }] })).toBe("upcoming"); // paid before the promise: not counted
  expect(classifyPtpPlan({ ...base, instalments: [{ date: "2026-11-10", amount: null }], payments: [{ day: "2026-11-10", amount: 1 }] })).toBe("kept");
});

test("classifyPtpPlan: kept only when every instalment is kept inside its grace window", () => {
  const plan = [
    { date: "2026-11-10", amount: 1000 },
    { date: "2026-11-12", amount: 2000 },
  ];
  const base = { instalments: plan, graceDays: 1, madeOn: "2026-11-08" };
  const first = { day: "2026-11-10", amount: 1000 };
  const second = { day: "2026-11-13", amount: 2000 };
  expect(classifyPtpPlan({ ...base, today: "2026-11-13", payments: [first, second] })).toBe("kept");
  // First instalment paid, second not yet due: still upcoming.
  expect(classifyPtpPlan({ ...base, today: "2026-11-11", payments: [first] })).toBe("upcoming");
  // First instalment missed once its grace is over: broken even though the second may still come.
  expect(classifyPtpPlan({ ...base, today: "2026-11-12", payments: [] })).toBe("broken");
  // Second paid after its grace window: broken.
  expect(classifyPtpPlan({ ...base, today: "2026-11-20", payments: [first, { day: "2026-11-14", amount: 2000 }] })).toBe("broken");
  // One lump sum covering both amounts on the first day keeps both.
  expect(classifyPtpPlan({ ...base, today: "2026-11-20", payments: [{ day: "2026-11-10", amount: 3000 }] })).toBe("kept");
  // Instalments given out of order are sorted first.
  expect(classifyPtpPlan({ ...base, instalments: [plan[1], plan[0]], today: "2026-11-13", payments: [first, second] })).toBe("kept");
});

test("ptpInstalmentsOf falls back to the summary for old rows with no instalments", () => {
  expect(ptpInstalmentsOf({ ptpDate: "2026-11-10", ptpAmount: 500 })).toEqual([{ date: "2026-11-10", amount: 500 }]);
  expect(ptpInstalmentsOf({ ptpDate: null, ptpAmount: null })).toEqual([]);
  expect(ptpInstalmentsOf({ ptpDate: "2026-11-10", ptpAmount: 500, instalments: [{ date: "2026-11-09", amount: 100 }] })).toEqual([{ date: "2026-11-09", amount: 100 }]);
});

test("collectionStatus: paid, part paid, unpaid, closed and nothing due", () => {
  expect(collectionStatus({ overdue: 0, startDue: 5000, collected: 5000, loanClosed: false })).toBe("PAID");
  expect(collectionStatus({ overdue: 3000, startDue: 5000, collected: 2000, loanClosed: false })).toBe("PART_PAID");
  expect(collectionStatus({ overdue: 5000, collected: 0 })).toBe("UNPAID");
  expect(collectionStatus({ overdue: 0, collected: 0 })).toBe("NO_DUE");
  expect(collectionStatus({ overdue: 0, startDue: 5000, collected: 5000, loanClosed: true })).toBe("CLOSED");
});

test("userWiseRows counts each customer's money status per agent", () => {
  const row = (loanId: string, over: Partial<PeriodLoanRow>): PeriodLoanRow => ({ loanId, agentId: "a", overdue: 0, dpd: 30, outcomes: [], ptp: null, collected: 0, ...over });
  const [r] = userWiseRows([
    row("1", { startDue: 1000, collected: 1000 }),
    row("2", { startDue: 1000, overdue: 600, collected: 400 }),
    row("3", { overdue: 1000 }),
    row("4", { startDue: 1000, collected: 1000, loanClosed: true }),
    row("5", {}),
  ]);
  expect([r.fullyPaid, r.partlyPaid, r.unpaid, r.closed, r.recoveryPct]).toEqual([1, 1, 1, 1, 50]);
});
