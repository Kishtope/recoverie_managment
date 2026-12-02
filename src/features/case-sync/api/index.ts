import { api } from "@/lib/axios";
import type { EmiSyncRun, EmiSyncStatusResponse } from "../types";

// Reads the latest sync run (running or finished).
export const getCaseSyncStatus = async () => {
  const { data } = await api.get<EmiSyncStatusResponse>("/cases/sync");
  return data.run;
};

// Starts a sync; the server answers at once and keeps working in the background.
export const startCaseSync = async () => {
  const { data } = await api.post<{ run: EmiSyncRun }>("/cases/sync");
  return data.run;
};
