import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { addDays, monthStart, todayIst, toDbDate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { AGENCY_PERIODS, type AgencyDashboardResponse, type AgencyPeriod } from "@/features/agencies/types";

// First and last day ("yyyy-MM-dd") of a period; `from` null = no start (all time).
const periodRange = (period: AgencyPeriod, today: string): { from: string | null; to: string } => {
  if (period === "all-time") return { from: null, to: today };
  const thisMonth = monthStart(today);
  if (period === "this-month") return { from: thisMonth, to: today };
  return { from: monthStart(addDays(thisMonth, -1)), to: addDays(thisMonth, -1) };
};

// A SUM() / COUNT() from a raw query (Decimal, bigint, string or number depending on the driver) as a plain number.
const num = (v: unknown) => Number(String(v ?? 0));

// Overview numbers: agency counts, members, active cases, outstanding (overdue amount on the agency's active cases) and collected (payments in the
// chosen period), in total and per agency. A payment counts for the agency whose allocation was open at the end of the payment day (assigned before
// it, not ended before it), so a case moved to another agency later keeps its earlier payments with the first agency. Admin only.
export const GET = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const raw = new URL(req.url).searchParams.get("period") ?? "";
  const period = (AGENCY_PERIODS as readonly string[]).includes(raw) ? (raw as AgencyPeriod) : "this-month";
  const today = todayIst();
  const { from, to } = periodRange(period, today);
  // Agreements that have already ended or end within 30 days.
  const soon = toDbDate(addDays(today, 30));

  const [agencies, members, caseRows, collectedRows, agreementsEnding] = await Promise.all([
    prisma.agency.findMany({ select: { id: true, name: true, status: true }, orderBy: [{ name: "asc" }, { id: "asc" }] }),
    prisma.user.groupBy({ by: ["agencyId"], where: { agencyId: { not: null } }, _count: { _all: true } }),
    prisma.$queryRaw<{ agencyId: string; cases: unknown; total: unknown }[]>(Prisma.sql`
      SELECT a.agencyId AS agencyId, COUNT(*) AS cases, COALESCE(SUM(l.overdueAmount), 0) AS total
      FROM Allocation a JOIN Loan l ON l.id = a.loanId
      WHERE a.active = 1 AND a.agencyId IS NOT NULL AND l.status = 'ACTIVE'
      GROUP BY a.agencyId`),
    prisma.$queryRaw<{ agencyId: string; total: unknown }[]>(Prisma.sql`
      SELECT a.agencyId AS agencyId, COALESCE(SUM(p.amount), 0) AS total
      FROM Payment p
      JOIN Allocation a ON a.loanId = p.loanId
        AND a.assignedOn < DATE_ADD(p.paidOn, INTERVAL 1 DAY)
        AND (a.endedAt IS NULL OR a.endedAt >= DATE_ADD(p.paidOn, INTERVAL 1 DAY))
      WHERE a.agencyId IS NOT NULL AND p.paidOn <= ${to} ${from ? Prisma.sql`AND p.paidOn >= ${from}` : Prisma.empty}
      GROUP BY a.agencyId`),
    prisma.agency.count({ where: { status: "ACTIVE", agreementEnd: { not: null, lte: soon } } }),
  ]);

  const membersBy = new Map(members.map((m) => [m.agencyId, m._count._all]));
  const casesBy = new Map(caseRows.map((r) => [r.agencyId, { cases: num(r.cases), outstanding: num(r.total) }]));
  const collectedBy = new Map(collectedRows.map((r) => [r.agencyId, num(r.total)]));

  const items = agencies.map((a) => ({
    agencyId: a.id,
    name: a.name,
    status: a.status,
    members: membersBy.get(a.id) ?? 0,
    activeCases: casesBy.get(a.id)?.cases ?? 0,
    outstanding: casesBy.get(a.id)?.outstanding ?? 0,
    collected: collectedBy.get(a.id) ?? 0,
  }));
  const sum = (pick: (i: (typeof items)[number]) => number) => items.reduce((total, i) => total + pick(i), 0);
  const active = agencies.filter((a) => a.status === "ACTIVE").length;

  const body: AgencyDashboardResponse = {
    totals: {
      agencies: agencies.length,
      active,
      inactive: agencies.length - active,
      members: sum((i) => i.members),
      activeCases: sum((i) => i.activeCases),
      outstanding: sum((i) => i.outstanding),
      collected: sum((i) => i.collected),
      agreementsEnding,
    },
    items,
    from,
    to,
  };
  return NextResponse.json(body);
};
