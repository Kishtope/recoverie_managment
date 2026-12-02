import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { startCaseSync } from "../api";

// Starts a sync, then refreshes the sync status so the button switches to its running state and polling begins.
export const useStartCaseSync = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: startCaseSync,
    mutationKey: ["start-case-sync"],
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["get-case-sync"] });
      toast.add({ title: "Sync started", description: "Fetching the latest EMI due report. This can take a few minutes.", type: "success" });
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: ["get-case-sync"] });
      toast.add({ title: "Couldn't start the sync", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
