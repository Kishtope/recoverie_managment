import { expect, test } from "bun:test";
import { pickCallerId } from "./caller-id";

const pool = ["111", "222", "333"];

test("an empty pool gives no caller ID", async () => {
  expect(await pickCallerId([], "random", async () => null)).toBeUndefined();
  expect(await pickCallerId([], "round_robin", async () => null)).toBeUndefined();
});

test("random always stays inside the pool", async () => {
  for (let i = 0; i < 50; i++) expect(pool).toContain((await pickCallerId(pool, "random", async () => null)) as string);
});

test("round-robin takes the entry after the last used one and wraps", async () => {
  expect(await pickCallerId(pool, "round_robin", async () => "111")).toBe("222");
  expect(await pickCallerId(pool, "round_robin", async () => "333")).toBe("111");
});

test("round-robin starts at the first entry when the last value is unknown or missing", async () => {
  expect(await pickCallerId(pool, "round_robin", async () => "999")).toBe("111");
  expect(await pickCallerId(pool, "round_robin", async () => null)).toBe("111");
});
