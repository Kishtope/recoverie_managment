import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { setSecondaryAgent } from "../api";

// Sets or removes a case's backup agent, then refreshes the case and the lists. `agentName` rides along in the variables only to name the agent in the toast.
export const useSetSecondaryAgent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { loanId: string; agentId: string | null; agentName?: string }) => setSecondaryAgent({ loanId: vars.loanId, agentId: vars.agentId }),
    mutationKey: ["set-secondary-agent"],
    onSuccess: (_result, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-loan", vars.loanId] });
      queryClient.invalidateQueries({ queryKey: ["get-loans"] });
      toast.add({
        title: vars.agentId ? "Backup agent set" : "Backup agent removed",
        description: vars.agentId ? `${vars.agentName ?? "The agent"} can now work this case too.` : undefined,
        type: "success",
      });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't set backup agent", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
