import { normalizeNumber } from "../handle-call-event";
import { TelephonyError } from "../errors";
import type { TelephonyProvider } from "../types";
import { callDetailRecording, fetchDeepcallDay } from "./client";
import { deepcallConfig } from "./config";
import { toTelephonyError } from "./errors";
import { deepcallReportToEvent } from "./map-report";

const SOFTPHONE_ORIGIN = "https://app.deepcall.com";

export const deepcallProvider: TelephonyProvider = {
  name: "DEEPCALL",
  agentIdentity: "AGENT_ID",
  softphone: { url: `${SOFTPHONE_ORIGIN}/manager/login/m/webplugin/`, origin: SOFTPHONE_ORIGIN },
  webhookAck: "GODBLESSYOU",

  // Rings the agent's browser softphone first (webLogin=yes: only if logged in there), then the customer with the chosen CLI.
  startCall: async ({ agentId, customerNumber, callerId }) => {
    if (!agentId) throw new TelephonyError("Ask Admin to add your DeepCall agent ID on the Team page", 400);
    const { baseUrl, userId, token, mode } = deepcallConfig();
    const qs = new URLSearchParams({
      user_id: userId, token, mode,
      callFirst: "agent", agentType: "agent_id", agent_id: String(agentId), webLogin: "yes",
      customer: normalizeNumber(customerNumber),
      ...(callerId ? { customerCLI: callerId } : {}),
    });
    const res = await fetch(`${baseUrl}/api/v3/clickToCall/para?${qs}`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const body = (await res.json().catch(() => null)) as { status?: string; callid?: string | number; code?: string; message?: string } | null;
    if (body?.status === "success" && body.callid) return { providerCallId: String(body.callid) };
    throw toTelephonyError(body?.code, body?.message ?? `DeepCall HTTP ${res.status}`);
  },

  // One push report per call. An empty or non-JSON body is DeepCall's URL verification ping, so it yields no events.
  parseWebhook: async (req) => {
    const body = await req.json().catch(() => null);
    const list: unknown[] = Array.isArray(body) ? body : body ? [body] : [];
    return list.flatMap((item) => {
      const event = deepcallReportToEvent(item);
      return event ? [event] : [];
    });
  },

  fetchCallReport: fetchDeepcallDay,

  // The webhook gives a file path; Call Detail (rType=rcrd) gives a fetchable URL.
  resolveRecordingUrl: async ({ providerCallId, recordingUrl }) =>
    recordingUrl.startsWith("http") ? recordingUrl : providerCallId ? callDetailRecording(providerCallId) : null,
};
