import type { Prisma } from "@/generated/prisma/client";
import { fromDbDate } from "@/lib/dates";
import type { AgencyItem } from "@/features/agencies/types";

// What a list / detail query selects for one agency, including its owner, coverage and how many members and active cases it has.
export const agencySelect = {
  id: true,
  name: true,
  status: true,
  contactPerson: true,
  mobile: true,
  email: true,
  address: true,
  city: true,
  state: true,
  commissionPct: true,
  agreementStart: true,
  agreementEnd: true,
  maxActiveCases: true,
  createdAt: true,
  owner: { select: { id: true, name: true } },
  access: { select: { company: true, branch: true }, orderBy: [{ company: "asc" }, { branch: "asc" }] },
  _count: { select: { members: true, allocations: { where: { active: true } } } },
} satisfies Prisma.AgencySelect;

export type AgencyRow = Prisma.AgencyGetPayload<{ select: typeof agencySelect }>;

// Database row -> JSON for the API.
export const toAgencyItem = (a: AgencyRow): AgencyItem => ({
  id: a.id,
  name: a.name,
  status: a.status,
  owner: a.owner,
  contactPerson: a.contactPerson,
  mobile: a.mobile,
  email: a.email,
  address: a.address,
  city: a.city,
  state: a.state,
  commissionPct: a.commissionPct?.toNumber() ?? null,
  agreementStart: fromDbDate(a.agreementStart),
  agreementEnd: fromDbDate(a.agreementEnd),
  maxActiveCases: a.maxActiveCases,
  access: a.access,
  memberCount: a._count.members,
  activeCases: a._count.allocations,
  createdAt: a.createdAt.toISOString(),
});
