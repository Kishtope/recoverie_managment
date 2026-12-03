import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getCaseSyncStatus } from "../api";

// Latest sync run. While one is RUNNING it re-checks every 5 seconds (so every open page sees it finish); otherwise it stays quiet.
// When a run it watched finishes, the cases list is refreshed and a toast says how it ended; only one component per page should set `announce`
// (the Refresh button), the others just read the shared query so the toast is not shown twice.
export const useGetCaseSync = (enabled: boolean, announce = true) => {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryFn: getCaseSyncStatus,
    queryKey: ["get-case-sync"],
    enabled,
    refetchInterval: (q) => (q.state.data?.status === "RUNNING" ? 5000 : false),
  });

  // Id of the run last seen as RUNNING, so a finish is announced once and never for runs that ended before this page opened.
  const watchedRunId = useRef<string | null>(null);
  const run = query.data;
  useEffect(() => {
    if (!run || !announce) return;
    if (run.status === "RUNNING") {
      watchedRunId.current = run.id;
      return;
    }
    if (watchedRunId.current !== run.id) return;
    watchedRunId.current = null;
    queryClient.invalidateQueries({ queryKey: ["get-loans"] });
    if (run.status === "DONE") {
      toast.add({ title: "Cases updated", description: `${run.created} new, ${run.updated} refreshed${run.failed ? `, ${run.failed} skipped` : ""}.`, type: "success" });
    } else {
      toast.add({ title: "Sync failed", description: run.error ?? "The LMS report could not be loaded.", type: "error" });
    }
  }, [run, queryClient, announce]);

  return query;
};
