import { TelephonyError } from "../errors";

// DeepCall credentials from env. Throws a clear 503 (not a crash) when calling hasn't been set up on this server.
export const deepcallConfig = () => {
  const userId = process.env.DEEPCALL_USER_ID;
  const token = process.env.DEEPCALL_TOKEN;
  if (!userId || !token) throw new TelephonyError("Calling is not set up", 503);
  return {
    userId,
    token,
    baseUrl: (process.env.DEEPCALL_BASE_URL || "https://v4-api.deepcall.com").replace(/\/+$/, ""),
    // "developer" validates the parameters without placing a call; "live" really dials.
    mode: process.env.DEEPCALL_MODE === "developer" ? "developer" : "live",
  };
};
