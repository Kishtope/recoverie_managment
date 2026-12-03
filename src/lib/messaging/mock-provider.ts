import type { MessagingProvider } from "./types";

// Test provider: nothing is sent. The message goes to the server log so a developer can read it without a phone. A number ending in 0000 fails,
// so the failure path of a Broadcast can be tried without a real vendor.
export const mockMessagingProvider: MessagingProvider = {
  name: "MOCK",
  send: async ({ channel, to, text }) => {
    if (to.endsWith("0000")) throw new Error("Mock provider: number rejected");
    console.log(`[messaging:mock] ${channel} to ${to}: ${text}`);
  },
};
