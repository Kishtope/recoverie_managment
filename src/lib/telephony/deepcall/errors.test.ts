import { expect, test } from "bun:test";
import { toTelephonyError } from "./errors";

test("1515 asks the agent to log in to the softphone (409)", () => {
  const e = toTelephonyError("1515", "agent offline");
  expect(e.status).toBe(409);
  expect(e.message).toBe("Open the phone panel and log in to DeepCall first");
});

test("known codes map to their status; unknown codes pass the provider message through as 502", () => {
  expect(toTelephonyError("1507", undefined).status).toBe(400);
  expect(toTelephonyError("1512", undefined).status).toBe(409);
  expect(toTelephonyError("1566", undefined).status).toBe(403);
  expect(toTelephonyError("1556", undefined).status).toBe(503);
  const other = toTelephonyError("1999", "Something odd");
  expect(other.status).toBe(502);
  expect(other.message).toBe("Something odd");
});
