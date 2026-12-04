import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { bulkReassignLoans } from "../api";

// Moves the selected cases to one agent, then refreshes the lists and team numbers that depend on who holds them.
// Send `agentId` (one agent) or `agencyId` (spread across that agency's members). `agentName` / `agencyName` ride along in the variables only to name them in the toast.
export const useBulkReassign = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { loanIds: string[] } & ({ agentId: string; agentName: string } | { agencyId: string; agencyName: string })) =>
      bulkReassignLoans("agencyId" in vars ? { loanIds: vars.loanIds, agencyId: vars.agencyId } : { loanIds: vars.loanIds, agentId: vars.agentId }),
    mutationKey: ["bulk-reassign-loans"],
    onSuccess: (result, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-loans"] });
      queryClient.invalidateQueries({ queryKey: ["get-loan"] });
      queryClient.invalidateQueries({ queryKey: ["team-summary"] });
      queryClient.invalidateQueries({ queryKey: ["team-users"] });
      queryClient.invalidateQueries({ queryKey: ["get-agency-options"] });
      const target = "agencyId" in vars ? vars.agencyName : vars.agentName;
      const skipped = result.skipped.length;
      toast.add({
        title: "agencyId" in vars ? `${result.moved} ${result.moved === 1 ? "case" : "cases"} moved to ${target}` : `${result.moved} ${result.moved === 1 ? "case" : "cases"} reassigned`,
        description: skipped ? `${skipped} skipped (${result.skipped[0].reason.toLowerCase()}${skipped > 1 ? ", …" : ""}). Now allocated to ${target}.` : `Now allocated to ${target}.`,
        type: result.moved ? "success" : "warning",
      });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't reassign", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
