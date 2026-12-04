// Shapes shared by the agencies API and screens.
import type { Role } from "@/generated/prisma/client";

export const AGENCY_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type AgencyStatusValue = (typeof AGENCY_STATUSES)[number];
export const AGENCY_STATUS_LABELS: Record<AgencyStatusValue, string> = { ACTIVE: "Active", INACTIVE: "Inactive" };

// Status filter of the Agencies list: everything, or one status (kebab-case because it lives in the URL).
export const AGENCY_FILTERS = ["all", "active", "inactive"] as const;
export type AgencyFilter = (typeof AGENCY_FILTERS)[number];

// The two tabs of the Agencies page.
export const AGENCY_TABS = ["overview", "agencies"] as const;
export type AgencyTab = (typeof AGENCY_TABS)[number];
export const AGENCY_TAB_LABELS: Record<AgencyTab, string> = { overview: "Overview", agencies: "Agencies" };

// Period filter of the Overview tab's "collected" numbers.
export const AGENCY_PERIODS = ["this-month", "last-month", "all-time"] as const;
export type AgencyPeriod = (typeof AGENCY_PERIODS)[number];
export const AGENCY_PERIOD_LABELS: Record<AgencyPeriod, string> = { "this-month": "This month", "last-month": "Last month", "all-time": "All time" };

// A company + branch the agency may be given cases from.
export type AgencyAccessItem = { company: string; branch: string };

// One agency as the list, the detail page and the form see it. Dates are "yyyy-MM-dd".
export type AgencyItem = {
  id: string;
  name: string;
  status: AgencyStatusValue;
  owner: { id: string; name: string } | null;
  contactPerson: string | null;
  mobile: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  commissionPct: number | null;
  agreementStart: string | null;
  agreementEnd: string | null;
  maxActiveCases: number | null;
  access: AgencyAccessItem[];
  memberCount: number;
  activeCases: number;
  createdAt: string;
};

// `counts` fills the status toggle (all / active / inactive).
export type AgencyListResponse = { items: AgencyItem[]; total: number; page: number; pageSize: number; counts: Record<AgencyFilter, number> };
export type AgencyListQuery = { status: string; q: string; page: number; pageSize: number };

// One person working under an agency (shown on the detail page).
export type AgencyMember = { id: string; name: string; role: Role; status: "ACTIVE" | "DISABLED"; mobile: string | null };
export type AgencyDetailResponse = { agency: AgencyItem; members: AgencyMember[] };

// One agency in the allocation picker: `members` is how many active Agents / Callers the caller may give cases to.
export type AgencyOption = { id: string; name: string; members: number };

// Agency owners who can still be given an agency (plus the current owner when editing).
export type AgencyOwnerOptions = { owners: { id: string; name: string }[] };

// One row of the Overview performance table.
export type AgencyPerformanceItem = {
  agencyId: string;
  name: string;
  status: AgencyStatusValue;
  members: number;
  activeCases: number;
  outstanding: number; // overdue amount on the agency's active cases
  collected: number; // payments in the period on cases the agency held at the end of the payment day
};

export type AgencyDashboardResponse = {
  totals: { agencies: number; active: number; inactive: number; members: number; activeCases: number; outstanding: number; collected: number; agreementsEnding: number };
  items: AgencyPerformanceItem[];
  from: string | null;
  to: string;
};
