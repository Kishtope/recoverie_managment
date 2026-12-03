"use client";

import { AlertTriangleIcon } from "lucide-react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useGetCaseSync } from "../hooks/use-get-case-sync";
import { useStartCaseSync } from "../hooks/use-start-case-sync";
import type { EmiSyncRun } from "../types";

// Plain-language line for where a running sync is.
const describePhase = (run: EmiSyncRun) => {
  if (run.phase === "SAVING") return `Saving cases, batch ${run.batches + 1}. Your existing cases stay available.`;
  if (run.phase === "WAITING") return run.attempts > 0 ? `The LMS is preparing the report (check ${run.attempts}). Your existing cases stay available.` : "Waiting for the LMS report. Your existing cases stay available.";
  return "Asking the LMS for today's report. Your existing cases stay available.";
};

/**
 * @component SyncStatusBanner
 * @description Shows the state of the EMI Due Report sync above the cases list: a loader while it runs, and a clear error with a Retry button when the
 * latest run failed (so the loader is never endless). Nothing is shown otherwise. The list below stays usable with the previous data.
 */
export const SyncStatusBanner = () => {
  const { data: run } = useGetCaseSync(true, false);
  const { mutate: startSync, isPending } = useStartCaseSync();

  if (run?.status === "RUNNING" || isPending) {
    return (
      <Alert>
        <Spinner />
        <AlertTitle>Fetching the latest cases…</AlertTitle>
        <AlertDescription>{run?.status === "RUNNING" ? describePhase(run) : "Starting the sync."}</AlertDescription>
      </Alert>
    );
  }

  if (run?.status === "FAILED") {
    return (
      <Alert variant="destructive">
        <AlertTriangleIcon />
        <AlertTitle>The latest sync didn&apos;t finish</AlertTitle>
        <AlertDescription>{run.error ?? "The LMS report could not be loaded."} Showing the last saved cases.</AlertDescription>
        <AlertAction>
          <Button size="sm" variant="outline" onClick={() => startSync()}>Retry</Button>
        </AlertAction>
      </Alert>
    );
  }

  return null;
};
