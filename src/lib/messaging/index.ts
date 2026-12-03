import { mockMessagingProvider } from "./mock-provider";
import { realMessagingProvider } from "./real-provider";
import type { MessagingProvider } from "./types";

// The provider chosen by env MESSAGING_PROVIDER ("mock" is the default, "real" once a vendor is connected). Any other value is a clear error.
export const getMessagingProvider = (): MessagingProvider => {
  const name = (process.env.MESSAGING_PROVIDER || "mock").toLowerCase();
  if (name === "mock") return mockMessagingProvider;
  if (name === "real") return realMessagingProvider;
  throw new Error(`Unknown MESSAGING_PROVIDER "${name}" (use "mock" or "real")`);
};
