import type { CallStatus } from "@/generated/prisma/client";

// Customer answered (we use callFirst=agent, so From = agent and To = customer).
const CONNECTED = new Set([3, 5]);
// Agent answered but the customer didn't: the agent must log an outcome.
const MISSED = new Set([6, 8, 10, 14, 15, 20, 21]);

// Maps DeepCall's numeric callStatus to ours. Anything unknown counts as an agent-side failure (no outcome needed).
export const mapDeepcallStatus = (code: number): CallStatus => (CONNECTED.has(code) ? "CONNECTED" : MISSED.has(code) ? "MISSED" : "FAILED");

const TEXT: Record<number, string> = {
  4: "Agent did not answer",
  6: "Customer did not answer",
  7: "Agent's phone was busy",
  8: "Customer was busy",
  9: "Agent unreachable",
  10: "Customer unreachable",
  11: "Agent rejected the call",
  12: "Agent's line failed",
  13: "Agent's line failed",
  14: "Customer rejected the call",
  15: "Customer's line failed",
  16: "Call failed",
  17: "Call failed",
  18: "Call failed",
  19: "Call failed",
  20: "Customer did not answer",
  21: "Customer did not answer",
};

// Short human reason stored as failureReason for calls that did not connect; undefined for answered calls.
export const deepcallStatusText = (code: number): string | undefined =>
  CONNECTED.has(code) ? undefined : (TEXT[code] ?? `DeepCall status ${code}`);
