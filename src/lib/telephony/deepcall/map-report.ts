import { z } from "zod";
import type { CallEvent } from "../types";
import { deepcallStatusText, mapDeepcallStatus } from "./status";

// Lenient: DeepCall may add fields, and numbers sometimes arrive as strings.
const reportSchema = z.looseObject({
  callId: z.union([z.string(), z.number()]),
  cType: z.string().optional(),
  callStatus: z.coerce.number(),
  cNumber: z.union([z.string(), z.number()]).optional(),
  custAnswerSTime: z.string().nullish(),
  firstAnswerTime: z.string().nullish(),
  lastHangupTime: z.string().nullish(),
  ivrETime: z.string().nullish(),
  talkDuration: z.coerce.number().optional(),
  recordings: z.array(z.looseObject({ file: z.string().optional() })).nullish(),
});

// DeepCall times are "YYYY-MM-DD HH:MM:SS" in IST; returns ISO with the +05:30 offset, or undefined for blank/zero/odd values.
export const istToIso = (value: string | null | undefined) => {
  const m = value?.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/);
  if (!m || m[1] === "0000-00-00") return undefined;
  return `${m[1]}T${m[2]}+05:30`;
};

// Turns one DeepCall push report into our normalized event; null when it isn't a call report (e.g. the URL verification ping).
export const deepcallReportToEvent = (raw: unknown): CallEvent | null => {
  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success) return null;
  const r = parsed.data;
  const status = mapDeepcallStatus(r.callStatus);
  return {
    providerCallId: String(r.callId),
    direction: r.cType === "IBD" ? "INBOUND" : "OUTBOUND",
    status,
    answeredAt: istToIso(r.custAnswerSTime) ?? istToIso(r.firstAnswerTime),
    endedAt: istToIso(r.lastHangupTime) ?? istToIso(r.ivrETime),
    durationSec: r.talkDuration !== undefined && r.talkDuration >= 0 ? Math.floor(r.talkDuration) : undefined,
    recordingUrl: r.recordings?.[0]?.file || undefined,
    customerNumber: r.cNumber === undefined ? undefined : String(r.cNumber),
    failureReason: status === "FAILED" ? deepcallStatusText(r.callStatus) : undefined,
  };
};
