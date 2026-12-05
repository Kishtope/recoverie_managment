import { TelephonyError } from "../errors";

const LOGIN = "Open the phone panel and log in to DeepCall first";

// Turns DeepCall's click-to-call error code into an error the agent can act on.
export const toTelephonyError = (code: string | undefined, message: string | undefined) => {
  switch (code) {
    case "1514": case "1515": case "1543": case "1544": case "1545":
      return new TelephonyError(LOGIN, 409, code);
    case "1507":
      return new TelephonyError("Your DeepCall agent ID is wrong. Ask Admin to fix it on the Team page", 400, code);
    case "1512": case "1546":
      return new TelephonyError("This number is on the DND/DNC list", 409, code);
    case "1566":
      return new TelephonyError("Outside calling hours", 403, code);
    case "1556": case "1557":
      return new TelephonyError("All lines are busy, try again in a minute", 503, code);
    case "1535":
      return new TelephonyError("Caller ID is not valid in DeepCall", 400, code);
    default:
      return new TelephonyError(message || "Couldn't place the call", 502, code);
  }
};
