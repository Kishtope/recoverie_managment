import { expect, test } from "bun:test";
import { createUserSchema } from "./schemas";

const valid = { name: "Asha", email: "a@x.com", password: "password1", role: "AGENT", access: [] };

test("non-admin without reportsToId is rejected (API returns 400)", () => {
  const r = createUserSchema.safeParse(valid);
  expect(r.success).toBe(false);
  expect(!r.success && r.error.issues[0].path).toEqual(["reportsToId"]);
});

test("admin needs no reportsToId; non-admin with one passes", () => {
  expect(createUserSchema.safeParse({ ...valid, role: "ADMIN" }).success).toBe(true);
  expect(createUserSchema.safeParse({ ...valid, reportsToId: "m1" }).success).toBe(true);
});

test("productIds defaults to empty and accepts a list", () => {
  const base = { ...valid, role: "ADMIN" };
  expect(createUserSchema.parse(base).productIds).toEqual([]);
  expect(createUserSchema.parse({ ...base, productIds: ["p1", "p2"] }).productIds).toEqual(["p1", "p2"]);
});

test("deepcallAgentId accepts null, absent and positive whole numbers", () => {
  const base = { ...valid, role: "ADMIN" };
  expect(createUserSchema.safeParse({ ...base, deepcallAgentId: null }).success).toBe(true);
  expect(createUserSchema.safeParse(base).success).toBe(true);
  expect(createUserSchema.safeParse({ ...base, deepcallAgentId: 4021 }).success).toBe(true);
});

test("deepcallAgentId rejects 0, negatives and decimals", () => {
  const base = { ...valid, role: "ADMIN" };
  for (const bad of [0, -3, 1.5]) expect(createUserSchema.safeParse({ ...base, deepcallAgentId: bad }).success).toBe(false);
});
