import { api } from "@/lib/axios";
import type { CreateAgencyInput, UpdateAgencyInput } from "../schemas";
import type { AgencyDashboardResponse, AgencyDetailResponse, AgencyItem, AgencyOption, AgencyListQuery, AgencyListResponse, AgencyOwnerOptions, AgencyPeriod } from "../types";

// Fetches one page of agencies for a status filter; "all" and empty filters are left out of the query.
export const getAgencies = async (query: AgencyListQuery) => {
  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== "" && v !== "all"));
  const { data } = await api.get<AgencyListResponse>("/agencies", { params });
  return data;
};

// Fetches one agency with its members.
export const getAgency = async (id: string) => {
  const { data } = await api.get<AgencyDetailResponse>(`/agencies/${id}`);
  return data;
};

// Fetches the Overview numbers (totals and per-agency table) for a period.
export const getAgencyDashboard = async (period: AgencyPeriod) => {
  const { data } = await api.get<AgencyDashboardResponse>("/agencies/dashboard", { params: { period } });
  return data;
};

// Fetches the users who can be picked as owner; `agencyId` keeps the current owner in the list when editing.
export const getAgencyOwnerOptions = async (agencyId?: string) => {
  const { data } = await api.get<AgencyOwnerOptions>("/agencies/owner-options", { params: agencyId ? { agencyId } : {} });
  return data;
};

// Fetches the agencies the caller can allocate cases to (Admin / Manager), each with its in-scope member count.
export const getAgencyOptions = async () => {
  const { data } = await api.get<{ items: AgencyOption[] }>("/agencies/options");
  return data.items;
};

// Creates an agency (optionally with its owner and coverage).
export const createAgency = async (body: CreateAgencyInput) => {
  const { data } = await api.post<{ agency: AgencyItem }>("/agencies", body);
  return data.agency;
};

// Edits an agency or switches it Active / Inactive; `id` is the path, the rest is the body.
export const updateAgency = async ({ id, ...body }: UpdateAgencyInput & { id: string }) => {
  const { data } = await api.patch<{ agency: AgencyItem }>(`/agencies/${id}`, body);
  return data.agency;
};
