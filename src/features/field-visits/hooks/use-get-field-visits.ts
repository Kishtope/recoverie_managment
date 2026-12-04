import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getFieldAgents, getFieldVisits } from "../api";
import type { FieldVisitListQuery } from "../types";

// Paginated visits for a filter; keeps the previous page visible while the next one loads.
export const useGetFieldVisits = (query: FieldVisitListQuery) =>
  useQuery({
    queryFn: () => getFieldVisits(query),
    queryKey: ["get-field-visits", query],
    placeholderData: keepPreviousData,
  });

// Active field agents for the Assign / Send-to-field pickers; `enabled` holds the fetch back until a dialog is open.
export const useGetFieldAgents = (enabled = true) =>
  useQuery({
    queryFn: getFieldAgents,
    queryKey: ["get-field-agents"],
    enabled,
  });
