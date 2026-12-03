import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getPartPayments } from "../api";
import type { PartPaymentListQuery } from "../types";

// Paginated part-payment plans; keeps the previous page visible while the next one loads. `enabled` holds the fetch back while another tab is showing.
export const useGetPartPayments = (query: PartPaymentListQuery, enabled = true) =>
  useQuery({
    queryFn: () => getPartPayments(query),
    queryKey: ["get-part-payments", query],
    placeholderData: keepPreviousData,
    enabled,
  });
