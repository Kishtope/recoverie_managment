import { prisma } from "../src/lib/prisma";
import { addDays, toDbDate, todayIst } from "../src/lib/dates";
import { paymentDedupeKey } from "../src/lib/imports/payments";
import { notificationKey } from "../src/lib/notifications";

// Marks the dummy loans so a re-run removes exactly these and builds them again.
const PREFIX = "ST-";

type State = "PENDING" | "APPROVED" | "COMPLETED" | "EXPIRED" | "REJECTED";

// One dummy loan with (at most) one settlement. Days are relative to today: negative = in the past.
type Plan = {
  key: string; // agreement suffix
  customer: string; // same customer name on two plans = one customer with two loans
  agent: string; // agent email
  company: "AF" | "BLD" | "MF" | "MMPL";
  branch: string;
  dpd: number;
  overdue: number;
  state: State;
  requested: number; // what the customer would pay
  requestedAgo: number; // days since the agent asked
  decidedAgo?: number; // days since it was decided
  validTillIn?: number; // deadline, days from today (APPROVED / COMPLETED / EXPIRED)
  payments?: [number, number][]; // [days ago, amount] received after approval
  note?: string; // the approver's note
  doNotCall?: boolean;
  dispute?: boolean;
};

// Covers every status, both sides of the Manager limit, a customer with two loans, a partial payment, an offer expiring in two days,
// a do-not-call customer and a disputed case, so the settlement screens, filters, notifications, report and compliance checks all have data.
const PLAN: Plan[] = [
  { key: "01", customer: "Sunita Kale", agent: "agent1@example.com", company: "AF", branch: "Balaghat", dpd: 120, overdue: 20000, state: "PENDING", requested: 15000, requestedAgo: 1 }, // 25%: needs an Admin
  { key: "02", customer: "Tarun Bhoyar", agent: "agent1@example.com", company: "AF", branch: "Balaghat", dpd: 55, overdue: 10000, state: "PENDING", requested: 9000, requestedAgo: 0 }, // 10%: a Manager can decide
  { key: "03", customer: "Uma Dhurve", agent: "agent2@example.com", company: "BLD", branch: "Mandla", dpd: 95, overdue: 30000, state: "APPROVED", requested: 21000, requestedAgo: 3, decidedAgo: 2, validTillIn: 5, payments: [[1, 8000]] }, // part paid: 13,000 short
  { key: "04", customer: "Vijay Raut", agent: "agent2@example.com", company: "BLD", branch: "Mandla", dpd: 70, overdue: 12000, state: "APPROVED", requested: 9600, requestedAgo: 6, decidedAgo: 5, validTillIn: 2 }, // expires in 2 days
  { key: "05", customer: "Wasim Shaikh", agent: "agent1@example.com", company: "AF", branch: "Balaghat", dpd: 150, overdue: 25000, state: "COMPLETED", requested: 15000, requestedAgo: 14, decidedAgo: 12, validTillIn: -5, payments: [[7, 15000]], note: "Customer agreed to pay in one go" },
  { key: "06", customer: "Yamini Gode", agent: "field1@example.com", company: "AF", branch: "Khairlanji", dpd: 80, overdue: 8000, state: "EXPIRED", requested: 6000, requestedAgo: 22, decidedAgo: 20, validTillIn: -10 },
  { key: "07", customer: "Zoya Pathan", agent: "agent2@example.com", company: "BLD", branch: "Mandla", dpd: 40, overdue: 6000, state: "REJECTED", requested: 2000, requestedAgo: 4, decidedAgo: 3, note: "Offer is too low for this DPD" },
  // One customer, two loans: the case page of either shows both offers.
  { key: "08A", customer: "Aarav Nagpure", agent: "agent1@example.com", company: "AF", branch: "Balaghat", dpd: 100, overdue: 18000, state: "COMPLETED", requested: 12000, requestedAgo: 20, decidedAgo: 18, validTillIn: -8, payments: [[10, 12000]] },
  { key: "08B", customer: "Aarav Nagpure", agent: "agent1@example.com", company: "AF", branch: "Balaghat", dpd: 35, overdue: 7000, state: "PENDING", requested: 6000, requestedAgo: 0 },
  // Compliance: approving is blocked for both until the flag is cleared (rejecting still works).
  { key: "09", customer: "Bharti Sahu", agent: "agent1@example.com", company: "AF", branch: "Balaghat", dpd: 65, overdue: 9000, state: "PENDING", requested: 7000, requestedAgo: 2, doNotCall: true },
  { key: "10", customer: "Chetan Warkade", agent: "field1@example.com", company: "AF", branch: "Khairlanji", dpd: 90, overdue: 11000, state: "PENDING", requested: 8000, requestedAgo: 2, dispute: true },
];

// Dummy customers and loans with settlements in every status (re-running replaces them). Needs the main seed first (users).
export const seedSettlements = async () => {
  const people = await prisma.user.findMany({ where: { email: { in: [...new Set(PLAN.map((p) => p.agent)), "manager@example.com"] } }, select: { id: true, email: true } });
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  const manager = people.find((p) => p.email === "manager@example.com");
  if (!admin || !manager) {
    console.log("Settlements skipped: run the main seed first (needs the admin, the manager and the agents).");
    return;
  }
  const agentId = new Map(people.map((p) => [p.email, p.id]));

  // Remove the previous dummy settlements, payments, loans and customers (and their bell items).
  const old = await prisma.loan.findMany({ where: { agreementNo: { startsWith: PREFIX } }, select: { id: true, customerId: true } });
  if (old.length) {
    const loanIds = old.map((l) => l.id);
    await prisma.notification.deleteMany({ where: { entityId: { in: loanIds } } });
    await prisma.settlement.deleteMany({ where: { loanId: { in: loanIds } } });
    await prisma.payment.deleteMany({ where: { loanId: { in: loanIds } } });
    await prisma.allocation.deleteMany({ where: { loanId: { in: loanIds } } });
    await prisma.loan.deleteMany({ where: { id: { in: loanIds } } });
    await prisma.customer.deleteMany({ where: { id: { in: [...new Set(old.map((l) => l.customerId))] } } });
  }

  const today = todayIst();
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
  const customers = new Map<string, string>(); // customer name -> id, so two plans can share one customer
  const loanByKey = new Map<string, string>();

  for (const [i, p] of PLAN.entries()) {
    let customerId = customers.get(p.customer);
    if (!customerId) {
      const customer = await prisma.customer.create({
        data: { name: p.customer, mobilePrimary: `96${String(31000000 + i * 211).padStart(8, "0")}`, area: p.branch, pin: "481001", doNotCall: !!p.doNotCall },
      });
      customerId = customer.id;
      customers.set(p.customer, customerId);
    }
    const loan = await prisma.loan.create({
      data: {
        agreementNo: `${PREFIX}${p.key}`,
        customerId,
        company: p.company,
        branch: p.branch,
        dpd: p.dpd,
        overdueAmount: p.overdue,
        emiAmount: 2500,
        pendingEmis: Math.max(1, Math.ceil(p.dpd / 30)),
        escalatedAt: p.dispute ? new Date() : null,
      },
    });
    loanByKey.set(p.key, loan.id);
    const agent = agentId.get(p.agent);
    if (!agent) continue;
    await prisma.allocation.create({ data: { loanId: loan.id, activeLoanId: loan.id, agentId: agent, assignedById: admin.id, assignedOn: ago(p.requestedAgo + 5) } });

    const decided = p.decidedAgo !== undefined;
    const completed = p.state === "COMPLETED";
    const recovered = completed ? (p.payments ?? []).reduce((sum, [, amount]) => sum + amount, 0) : null;
    await prisma.settlement.create({
      data: {
        loanId: loan.id,
        requestedById: agent,
        requestedAmount: p.requested,
        waiverAmount: p.overdue - p.requested,
        remarks: "Customer can pay once; asked for a waiver",
        status: p.state,
        decidedById: decided ? manager.id : null,
        decidedAt: decided ? ago(p.decidedAgo as number) : null,
        decisionNote: p.note ?? null,
        validTill: p.validTillIn === undefined ? null : toDbDate(addDays(today, p.validTillIn)),
        completedAt: completed ? toDbDate(addDays(today, -((p.payments?.[0]?.[0]) ?? 0))) : null,
        recoveredAmount: recovered,
        createdAt: ago(p.requestedAgo),
      },
    });
    // Payments received after approval (these are what the auto-complete and "short by" figures are worked out from).
    for (const [daysAgo, amount] of p.payments ?? []) {
      const paidOn = toDbDate(addDays(today, -daysAgo));
      const receiptNo = `R-ST-${p.key}`;
      await prisma.payment.create({ data: { loanId: loan.id, amount, paidOn, mode: "UPI", receiptNo, dedupeKey: paymentDedupeKey(loan.id, paidOn, amount, receiptNo) } });
    }
  }

  // A few bell items for the agents: approved, paid in full, and an offer about to expire.
  const bell: [string, "SETTLEMENT_APPROVED" | "SETTLEMENT_COMPLETED" | "SETTLEMENT_EXPIRING", string][] = [
    ["agent2@example.com", "SETTLEMENT_APPROVED", "03"],
    ["agent1@example.com", "SETTLEMENT_COMPLETED", "05"],
    ["agent2@example.com", "SETTLEMENT_EXPIRING", "04"],
  ];
  for (const [email, type, key] of bell) {
    const userId = agentId.get(email);
    const loanId = loanByKey.get(key);
    if (!userId || !loanId) continue;
    await prisma.notification.createMany({ data: [{ userId, type, entity: "loan", entityId: loanId, dedupeKey: notificationKey({ userId, type, loanId, day: today }) }], skipDuplicates: true });
  }
  console.log(`Seeded ${PLAN.length} dummy loans with settlements for 10 customers (pending, approved, completed, expired, rejected; one customer has two loans).`);
};
