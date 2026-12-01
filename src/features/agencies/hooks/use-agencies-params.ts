import { useUrlListParams, type FilterConfig } from "@/hooks/use-url-list-params";
import { AGENCY_FILTERS, AGENCY_PERIODS, AGENCY_TABS } from "../types";

// Agencies page state kept in the URL (?tab=&status=&period=&q=&page=); defaults (Overview, All, This month) are never written.
const AGENCIES_FILTERS: FilterConfig = {
  tab: { default: "overview", values: AGENCY_TABS },
  status: { default: "all", values: AGENCY_FILTERS },
  period: { default: "this-month", values: AGENCY_PERIODS },
};

// Tab, status, period, search and page of the Agencies page. Changing any filter goes back to page 1.
export const useAgenciesParams = () => useUrlListParams(AGENCIES_FILTERS);
