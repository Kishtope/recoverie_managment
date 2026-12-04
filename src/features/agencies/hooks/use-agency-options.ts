import { useQuery } from "@tanstack/react-query";
import { getAgencyOptions } from "../api";

// Active agencies (with in-scope member counts) the caller can allocate cases to; `enabled` keeps non-allocators from calling the route.
export const useAgencyOptions = (enabled: boolean) =>
  useQuery({
    queryFn: getAgencyOptions,
    queryKey: ["get-agency-options"],
    enabled,
    staleTime: 60_000,
  });
