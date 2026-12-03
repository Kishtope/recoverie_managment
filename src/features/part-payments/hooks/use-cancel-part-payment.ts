import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { cancelPartPayment } from "../api";

// Cancels an open plan, then refreshes the case and the Part payment list.
export const useCancelPartPayment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelPartPayment,
    mutationKey: ["cancel-part-payment"],
    onSuccess: (_result, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-loan", vars.loanId] });
      queryClient.invalidateQueries({ queryKey: ["get-part-payments"] });
      toast.add({ title: "Plan cancelled", description: "Payments already received are kept.", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't cancel the plan", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
