// One run of the EMI Due Report sync, as the API returns it (dates are ISO strings).
export type EmiSyncRun = {
  id: string;
  requestId: number | null;
  reportDate: string;
  status: "RUNNING" | "DONE" | "FAILED";
  phase: "REQUESTING" | "WAITING" | "SAVING"; // where a RUNNING sync is
  triggeredBy: string;
  total: number;
  created: number;
  updated: number;
  failed: number;
  attempts: number; // status checks made while waiting for the LMS report
  batches: number;
  failedBatches: number;
  isActive: boolean; // the latest report that was saved completely
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
};

// The sync state answer: the latest run, or null before the first one.
export type EmiSyncStatusResponse = { run: EmiSyncRun | null };
