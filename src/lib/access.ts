import type { Prisma, Role } from "@/generated/prisma/client";

// The signed-in user as every route sees it: always read from the DB, never trusted from the JWT.
export type CurrentUser = {
  id: string;
  name: string;
  email: string | null;
  role: Role;
  agencyId: string | null;
  // True until the user replaces an admin-set password (see /api/auth/set-password).
  mustChangePassword: boolean;
  agency: { id: string; name: string } | null;
  access: { company: string; branch: string }[];
};

// Prisma `where` for the User table limited to what `user` may see (server-side access rule).
// Admin: all. Manager: self + direct reports + users sharing one of their company/branch grants.
// Agency owner: their agency's members. Agent: only themselves.
export const userScopeWhere = (user: CurrentUser): Prisma.UserWhereInput => {
  switch (user.role) {
    case "ADMIN":
      return {};
    case "MANAGER":
      return {
        OR: [
          { id: user.id },
          { reportsToId: user.id },
          ...user.access.map(({ company, branch }) => ({ access: { some: { company: company as never, branch } } })),
        ],
      };
    case "AGENCY_OWNER":
      return user.agencyId ? { OR: [{ id: user.id }, { agencyId: user.agencyId }] } : { id: user.id };
    default:
      return { id: user.id };
  }
};

// Prisma `where` for the Call table limited to what `user` may see. An agent sees only their own calls; everyone else sees calls
// placed by users in their user scope or made on loans in their loan scope. Admin sees all (including inbound calls matched to no loan).
export const callScopeWhere = (user: CurrentUser): Prisma.CallWhereInput => {
  if (user.role === "ADMIN") return {};
  if (user.role === "AGENT" || user.role === "CALLER") return { agentId: user.id };
  return { OR: [{ agent: userScopeWhere(user) }, { loan: loanScopeWhere(user) }] };
};

// Prisma `where` for the Loan table limited to what `user` may see. Ownership follows the ACTIVE allocation only,
// so an agent whose case was reassigned stops seeing it. Admin: all. Manager: their team's cases + loans in their company/branch grants.
// Agency owner: their agency's cases. Agent: cases allocated to them, plus cases where they are the backup (secondary) agent. A backup agent also
// counts for the manager / agency owner they report to.
export const loanScopeWhere = (user: CurrentUser): Prisma.LoanWhereInput => {
  const active = (where: Prisma.AllocationWhereInput): Prisma.LoanWhereInput => ({ allocations: { some: { active: true, ...where } } });
  switch (user.role) {
    case "ADMIN":
      return {};
    case "MANAGER":
      return {
        OR: [
          active({ agentId: user.id }),
          active({ agent: { reportsToId: user.id } }),
          { secondaryAgentId: user.id },
          { secondaryAgent: { reportsToId: user.id } },
          ...user.access.map(({ company, branch }) => ({ company: company as never, branch })),
        ],
      };
    case "AGENCY_OWNER":
      return user.agencyId
        ? { OR: [active({ agencyId: user.agencyId }), { secondaryAgent: { agencyId: user.agencyId } }] }
        : { OR: [active({ agentId: user.id }), { secondaryAgentId: user.id }] };
    case "FIELD_AGENT":
      return { fieldVisits: { some: { fieldAgentId: user.id } } };
    default:
      return { OR: [active({ agentId: user.id }), { secondaryAgentId: user.id }] };
  }
};

// Prisma `where` for the FieldVisit table limited to what `user` may see. Admin: all. Field agent: only visits given to them.
// Manager / Agency owner: visits on loans in their loan scope (their team's cases, their agency's cases) and visits given to a field agent in their user scope.
export const fieldVisitScopeWhere = (user: CurrentUser): Prisma.FieldVisitWhereInput => {
  if (user.role === "ADMIN") return {};
  if (user.role === "FIELD_AGENT") return { fieldAgentId: user.id };
  return { OR: [{ loan: loanScopeWhere(user) }, { fieldAgent: userScopeWhere(user) }] };
};

// Loans where this user is the primary agent (the active allocation). Dashboard numbers and credit count only these.
export const primaryCaseWhere = (userId: string): Prisma.LoanWhereInput => ({ allocations: { some: { active: true, agentId: userId } } });

// Loans this user may act on (call, record outcomes and payments): the ones they hold, plus the ones where they are the backup agent.
export const ownCaseWhere = (userId: string): Prisma.LoanWhereInput => ({ OR: [primaryCaseWhere(userId), { secondaryAgentId: userId }] });
