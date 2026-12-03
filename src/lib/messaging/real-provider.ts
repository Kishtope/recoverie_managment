import type { MessagingProvider } from "./types";

// Skeleton for the real WhatsApp / SMS vendor. Nothing here works until the vendor is chosen; it fails loudly rather than guessing.
export const realMessagingProvider: MessagingProvider = {
  name: "REAL",
  // TODO(messaging): pick the vendor. Need: API base URL + key (env MESSAGING_API_KEY / MESSAGING_BASE_URL), the request body per channel, the approved
  // WhatsApp template ids (WhatsApp only delivers pre-approved templates to customers who did not message first) and the DLT-registered template and
  // sender id for SMS, and how a delivery failure is reported.
  send: async () => {
    throw new Error("Messaging provider not configured");
  },
};
