import { prisma } from "@/lib/prisma";
import type { CallEvent } from "../types";
import { deepcallConfig } from "./config";

type DetailData = { status?: string; duration?: string; recording?: string } | null;

// Calls DeepCall's Call Detail API for one call; null when DeepCall has nothing usable.
const callDetail = async (clId: string, rType?: string): Promise<DetailData> => {
  const { baseUrl, userId, token } = deepcallConfig();
  const res = await fetch(`${baseUrl}/api/v2/CallReport/detail`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId, token, clId, ...(rType ? { rType } : {}) }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const body = (await res?.json().catch(() => null)) as { data?: DetailData } | null;
  return body?.data ?? null;
};

// "HH:MM:SS" -> seconds.
const durationToSec = (value?: string) => {
  const p = value?.split(":").map(Number);
  return p?.length === 3 && p.every((n) => Number.isFinite(n)) ? p[0] * 3600 + p[1] * 60 + p[2] : undefined;
};

// Fetchable recording URL for a call (Call Detail with rType=rcrd), or null.
export const callDetailRecording = async (providerCallId: string) => {
  const data = await callDetail(providerCallId, "rcrd");
  return data?.recording?.startsWith("http") ? data.recording : null;
};

// Safety net for the nightly job: asks Call Detail about our own DeepCall calls of that day that are still INITIATED.
// Only answered calls are reported here; a call DeepCall can't confirm is left for the stale-call timeout rather than guessed at.
export const fetchDeepcallDay = async (day: string): Promise<CallEvent[]> => {
  const from = new Date(`${day}T00:00:00+05:30`);
  const to = new Date(from.getTime() + 24 * 3600_000);
  const open = await prisma.call.findMany({
    where: { provider: "DEEPCALL", status: "INITIATED", providerCallId: { not: null }, startedAt: { gte: from, lt: to } },
    select: { id: true, providerCallId: true },
  });
  const events: CallEvent[] = [];
  for (const call of open) {
    const data = await callDetail(call.providerCallId as string);
    if (data?.status?.toLowerCase() !== "answered") continue;
    events.push({
      providerCallId: call.providerCallId as string,
      callId: call.id,
      direction: "OUTBOUND",
      status: "CONNECTED",
      durationSec: durationToSec(data.duration),
      recordingUrl: data.recording?.startsWith("http") ? data.recording : undefined,
    });
  }
  return events;
};
