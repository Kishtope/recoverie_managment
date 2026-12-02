import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { getLoanLms } from "../api";

// Live LMS view of one case. Runs alongside useGetLoan (our own data) when the case page opens; a slow or failing LMS never blocks that page.
// Cached for a minute so flipping between tabs does not call the LMS again; one retry for a blip, none for "not found", which will not fix itself.
export const useGetLoanLms = (id: string) =>
  useQuery({
    queryFn: () => getLoanLms(id),
    queryKey: ["get-loan-lms", id],
    staleTime: 60_000,
    retry: (failureCount, error) => failureCount < 1 && !(isAxiosError(error) && error.response?.status === 404),
  });
