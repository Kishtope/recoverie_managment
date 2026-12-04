import { useUrlListParams, type FilterConfig } from "@/hooks/use-url-list-params";
import { FIELD_VISIT_FILTERS } from "../types";

// Field visits page state kept in the URL (?filter=&q=&page=); the default ("All open") is never written.
const FIELD_VISITS_FILTERS: FilterConfig = {
  filter: { default: "active", values: FIELD_VISIT_FILTERS },
};

// Filter, search and page of the Field visits page. Changing the filter goes back to page 1.
export const useFieldVisitsParams = () => useUrlListParams(FIELD_VISITS_FILTERS);
