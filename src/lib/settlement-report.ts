// Settlement numbers for the Settlements page report: how much was recovered vs waived, and by agent and agency. Pure so it is easy to test;
// the route loads the rows and the people.
const round2 = (n: number) => Math.round(n * 100) / 100;

export type ReportStatus = "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED" | "COMPLETED";

// One settlement as the report needs it.
export type ReportRow = { status: ReportStatus; requestedById: string; requestedAmount: number; waiverAmount: number; recoveredAmount: number | null };

// Who a settlement is credited to: the agent who asked and the agency they work for (null = no agency).
export type ReportPerson = { name: string; agencyId: string | null; agencyName: string | null };

export type ReportLine = { key: string; name: string; requests: number; completed: number; recovered: number; waived: number; waiverPct: number };

export type SettlementSummary = {
  counts: Record<ReportStatus, number>;
  recovered: number; // paid by customers on COMPLETED settlements
  waived: number; // given up on COMPLETED settlements
  waiverPct: number; // waived as a share of what those settlements were worth in full (waived + agreed amount)
  byAgent: ReportLine[];
  byAgency: ReportLine[];
};

// Waived as a percentage of waived + agreed (the overdue the offer started from); 0 when there is nothing.
const pctOf = (waived: number, agreed: number) => (waived + agreed > 0 ? round2((waived / (waived + agreed)) * 100) : 0);

// Adds one settlement to a group's running totals. `agreed` tracks the agreed amounts of the completed ones for the waiver %.
type Acc = { name: string; requests: number; completed: number; recovered: number; waived: number; agreed: number };
const add = (map: Map<string, Acc>, key: string, name: string, r: ReportRow) => {
  const acc = map.get(key) ?? { name, requests: 0, completed: 0, recovered: 0, waived: 0, agreed: 0 };
  acc.requests += 1;
  if (r.status === "COMPLETED") {
    acc.completed += 1;
    acc.recovered += r.recoveredAmount ?? r.requestedAmount;
    acc.waived += r.waiverAmount;
    acc.agreed += r.requestedAmount;
  }
  map.set(key, acc);
};

// Turns the running totals into report lines, biggest recovery first (ties by name so the order is stable).
const lines = (map: Map<string, Acc>): ReportLine[] =>
  [...map.entries()]
    .map(([key, a]) => ({ key, name: a.name, requests: a.requests, completed: a.completed, recovered: round2(a.recovered), waived: round2(a.waived), waiverPct: pctOf(a.waived, a.agreed) }))
    .sort((a, b) => b.recovered - a.recovered || a.name.localeCompare(b.name));

// Builds the summary. Money totals count COMPLETED settlements only (an approved offer has recovered nothing yet).
export const summarizeSettlements = (rows: ReportRow[], people: Map<string, ReportPerson>): SettlementSummary => {
  const counts: Record<ReportStatus, number> = { PENDING: 0, APPROVED: 0, REJECTED: 0, EXPIRED: 0, COMPLETED: 0 };
  const agents = new Map<string, Acc>();
  const agencies = new Map<string, Acc>();
  let recovered = 0;
  let waived = 0;
  let agreed = 0;
  for (const r of rows) {
    counts[r.status] += 1;
    if (r.status === "COMPLETED") {
      recovered += r.recoveredAmount ?? r.requestedAmount;
      waived += r.waiverAmount;
      agreed += r.requestedAmount;
    }
    const person = people.get(r.requestedById);
    add(agents, r.requestedById, person?.name ?? "Unknown", r);
    add(agencies, person?.agencyId ?? "none", person?.agencyName ?? "No agency", r);
  }
  return { counts, recovered: round2(recovered), waived: round2(waived), waiverPct: pctOf(waived, agreed), byAgent: lines(agents), byAgency: lines(agencies) };
};
