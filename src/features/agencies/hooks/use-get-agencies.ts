import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getAgencies, getAgency, getAgencyDashboard, getAgencyOwnerOptions } from "../api";
import type { AgencyListQuery, AgencyPeriod } from "../types";

// Paginated agencies for a status filter; keeps the previous page visible while the next one loads. `enabled` holds the fetch back (hidden tab).
export const useGetAgencies = (query: AgencyListQuery, enabled = true) =>
  useQuery({
    queryFn: () => getAgencies(query),
    queryKey: ["get-agencies", query],
    placeholderData: keepPreviousData,
    enabled,
  });

// One agency with its members for the detail page.
export const useGetAgency = (id: string) =>
  useQuery({
    queryFn: () => getAgency(id),
    queryKey: ["get-agency", id],
  });

// Overview numbers for a period; `enabled` holds the fetch back while another tab is showing.
export const useGetAgencyDashboard = (period: AgencyPeriod, enabled = true) =>
  useQuery({
    queryFn: () => getAgencyDashboard(period),
    queryKey: ["get-agency-dashboard", period],
    placeholderData: keepPreviousData,
    enabled,
  });

// Users who can be picked as owner; only fetched while the form is open.
export const useAgencyOwnerOptions = (enabled: boolean, agencyId?: string) =>
  useQuery({
    queryFn: () => getAgencyOwnerOptions(agencyId),
    queryKey: ["get-agency-owner-options", agencyId ?? null],
    enabled,
  });
