// The channels a Broadcast can use.
export const BROADCAST_CHANNELS = ["WHATSAPP", "SMS"] as const;
export type BroadcastChannel = (typeof BROADCAST_CHANNELS)[number];

// What the app needs from a WhatsApp / SMS vendor. Swap the implementation (mock -> a real vendor) without touching the rest of the app.
export type MessagingProvider = {
  name: "MOCK" | "REAL";
  // Sends one message to a 10-digit Indian mobile number; throws when the vendor refuses it (the Broadcast records the error for that recipient).
  send: (args: { channel: BroadcastChannel; to: string; text: string }) => Promise<void>;
};
