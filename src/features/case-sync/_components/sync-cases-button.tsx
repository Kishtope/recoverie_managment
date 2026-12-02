"use client";

import { RefreshCwIcon } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useGetCaseSync } from "../hooks/use-get-case-sync";
import { useStartCaseSync } from "../hooks/use-start-case-sync";

/**
 * @component SyncCasesButton
 * @description "Refresh" button that pulls the latest EMI Due Report from the LMS into the cases. Shows a spinner and stays disabled while any
 * sync (this user's, another user's or the daily cron's) is running, and a muted "Updated … ago" note from the last finished sync.
 */
export const SyncCasesButton = () => {
  const { data: run } = useGetCaseSync(true);
  const { mutate: startSync, isPending: isStarting } = useStartCaseSync();
  const isRunning = isStarting || run?.status === "RUNNING";
  // Only a finished sync counts as "updated"; a failed one is explained by the toast.
  const lastDone = run?.status === "DONE" && run.finishedAt ? run.finishedAt : null;

  return (
    <div className="flex items-center gap-2">
      {lastDone && !isRunning && (
        <span className="hidden text-xs text-muted-foreground lg:inline">Updated {formatDistanceToNow(new Date(lastDone), { addSuffix: true })}</span>
      )}
      <Button size="sm" variant="outline" disabled={isRunning} onClick={() => startSync()}>
        {isRunning ? <Spinner data-icon="inline-start" /> : <RefreshCwIcon data-icon="inline-start" />}
        {isRunning ? "Syncing…" : "Refresh"}
      </Button>
    </div>
  );
};
