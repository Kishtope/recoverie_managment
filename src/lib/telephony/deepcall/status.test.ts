import { expect, test } from "bun:test";
import { deepcallStatusText, mapDeepcallStatus } from "./status";

test("customer-answered codes are CONNECTED", () => {
  for (const code of [3, 5]) expect(mapDeepcallStatus(code)).toBe("CONNECTED");
});

test("agent answered but customer didn't is MISSED (agent must log an outcome)", () => {
  for (const code of [6, 8, 10, 14, 15, 20, 21]) expect(mapDeepcallStatus(code)).toBe("MISSED");
});

test("agent-side failures and unknown codes are FAILED", () => {
  for (const code of [4, 7, 9, 11, 12, 13, 16, 17, 18, 19, 99, 0]) expect(mapDeepcallStatus(code)).toBe("FAILED");
});

test("status text exists for failures and not for answered calls", () => {
  expect(deepcallStatusText(3)).toBeUndefined();
  expect(deepcallStatusText(4)).toBeTruthy();
  expect(deepcallStatusText(77)).toContain("77");
});
