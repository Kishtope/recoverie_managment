import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { correctRate, getRateCorrections, getRateLoan } from "../api";

// A loan's current ROI and EMI; runs only once a loan is chosen, and is always refetched so the figures are current.
export const useGetRateLoan = (loanId: string | null) =>
  useQuery({ queryFn: () => getRateLoan(loanId as string), queryKey: ["get-rate-loan", loanId], enabled: !!loanId, staleTime: 0 });

// Paged correction history; keeps the previous page visible while the next one loads.
export const useGetRateCorrections = (page: number, pageSize: number) =>
  useQuery({ queryFn: () => getRateCorrections({ page, pageSize }), queryKey: ["get-rate-corrections", page, pageSize], placeholderData: keepPreviousData });

// Corrects a loan's rate, then refreshes the loan figures, the history and the case pages that show the EMI.
export const useCorrectRate = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: correctRate,
    mutationKey: ["correct-rate"],
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-rate-loan", vars.loanId] });
      queryClient.invalidateQueries({ queryKey: ["get-rate-corrections"] });
      queryClient.invalidateQueries({ queryKey: ["get-loan", vars.loanId] });
      queryClient.invalidateQueries({ queryKey: ["get-loans"] });
      toast.add({ title: "Rate corrected", description: "The sync and imports won't overwrite it.", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't correct rate", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
