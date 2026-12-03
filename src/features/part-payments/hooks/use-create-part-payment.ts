import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { createPartPayment } from "../api";

// Saves a part-payment plan, then refreshes the case (plan and any "paid now" payment) and the lists that count money.
export const useCreatePartPayment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createPartPayment,
    mutationKey: ["create-part-payment"],
    onSuccess: (_plan, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-loan", vars.loanId] });
      queryClient.invalidateQueries({ queryKey: ["get-part-payments"] });
      queryClient.invalidateQueries({ queryKey: ["get-loans"] });
      queryClient.invalidateQueries({ queryKey: ["team-summary"] });
      toast.add({ title: "Part-payment plan saved", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't save the plan", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
