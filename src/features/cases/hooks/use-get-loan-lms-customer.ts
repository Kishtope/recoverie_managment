import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { getLoanLmsCustomer } from "../api";

// The case's customer as the LMS holds them. Runs in parallel with useGetLoan and useGetLoanLms when the case page opens; a slow or failing LMS never blocks that page.
// Cached for five minutes (a customer's profile rarely changes) so flipping between cases and back does not call the LMS again; one retry for a blip, none for "not found".
export const useGetLoanLmsCustomer = (id: string) =>
  useQuery({
    queryFn: () => getLoanLmsCustomer(id),
    queryKey: ["get-loan-lms-customer", id],
    staleTime: 5 * 60_000,
    retry: (failureCount, error) => failureCount < 1 && !(isAxiosError(error) && error.response?.status === 404),
  });
