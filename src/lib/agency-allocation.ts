import type { Prisma } from "@/generated/prisma/client";
import { userScopeWhere, type CurrentUser } from "@/lib/auth";
import { fromDbDate, todayIst } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import type { AllocationPlan } from "@/lib/allocation-plan";

// What the allocation engine needs to know about each person it may give cases to (shared by auto-allocate and bulk-reassign).
export const allocationPersonSelect = {
  id: true,
  name: true,
  agencyId: true,
  dpdBuckets: true,
  products: { select: { id: true } },
  access: { select: { company: true, branch: true } },
  _count: { select: { allocations: { where: { active: true } } } },
} satisfies Prisma.UserSelect;

// Returns an error message when `today` ("yyyy-MM-dd") is outside the agreement window; null when inside it. A missing date means no limit on that side.
export const agencyAgreementError = (start: string | null, end: string | null, today: string) => {
  if (start && today < start) return `The agreement starts on ${start}`;
  if (end && today > end) return `The agreement ended on ${end}`;
  return null;
};

// Loan filter limiting cases to the agency's company + branch pairs; no access rows means no restriction.
export const agencyBranchWhere = (access: { company: string; branch: string }[]): Prisma.LoanWhereInput =>
  access.length ? { OR: access.map(({ company, branch }) => ({ company: company as never, branch })) } : {};

// Keeps the first `remaining` assignments and moves the rest to `unassigned`; a null `remaining` means no cap.
export const capAssignments = (plan: AllocationPlan, remaining: number | null): AllocationPlan => {
  if (remaining === null || plan.assignments.length <= remaining) return plan;
  const keep = Math.max(0, remaining);
  return { assignments: plan.assignments.slice(0, keep), unassigned: [...plan.unassigned, ...plan.assignments.slice(keep).map((a) => a.loanId)] };
};

export type AllocationMember = Prisma.UserGetPayload<{ select: typeof allocationPersonSelect }>;
export type AllocationAgencyOutcome =
  | { ok: false; error: string }
  | { ok: true; agency: { id: string; name: string }; members: AllocationMember[]; loanWhere: Prisma.LoanWhereInput; remaining: number | null };

// Resolves an agency for allocation: checks it is active and inside its agreement, loads the members `user` may allocate to (active Agents /
// Callers of the agency inside the caller's scope), the loan filter from its branch access, and how many more cases it may take (null = no cap).
export const loadAllocationAgency = async (user: CurrentUser, agencyId: string, today: string = todayIst()): Promise<AllocationAgencyOutcome> => {
  const agency = await prisma.agency.findUnique({
    where: { id: agencyId },
    select: {
      id: true,
      name: true,
      status: true,
      agreementStart: true,
      agreementEnd: true,
      maxActiveCases: true,
      access: { select: { company: true, branch: true } },
      _count: { select: { allocations: { where: { active: true } } } },
    },
  });
  if (!agency) return { ok: false, error: "Agency not found" };
  if (agency.status !== "ACTIVE") return { ok: false, error: `${agency.name} is inactive` };
  const window = agencyAgreementError(fromDbDate(agency.agreementStart), fromDbDate(agency.agreementEnd), today);
  if (window) return { ok: false, error: `${agency.name}: ${window.charAt(0).toLowerCase()}${window.slice(1)}` };

  const members = await prisma.user.findMany({
    where: { AND: [userScopeWhere(user), { agencyId, status: "ACTIVE", role: { in: ["AGENT", "CALLER"] } }] },
    select: allocationPersonSelect,
  });
  if (members.length === 0) return { ok: false, error: "This agency has no active members you can allocate to" };

  const remaining = agency.maxActiveCases === null ? null : agency.maxActiveCases - agency._count.allocations;
  if (remaining !== null && remaining <= 0) return { ok: false, error: `${agency.name} has reached its case limit` };

  return { ok: true, agency: { id: agency.id, name: agency.name }, members, loanWhere: agencyBranchWhere(agency.access), remaining };
};
