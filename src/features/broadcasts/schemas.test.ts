import { expect, test } from "bun:test";
import { broadcastPreviewSchema, broadcastSchema } from "./schemas";

const base = { name: "December reminder", channel: "WHATSAPP", body: "Hi {name}, please pay.", useFilters: true, filters: {}, numbers: "" };

test("a broadcast needs a name, a known channel, a message and an audience", () => {
  expect(broadcastSchema.safeParse(base).success).toBe(true);
  expect(broadcastSchema.safeParse({ ...base, name: "x" }).success).toBe(false);
  expect(broadcastSchema.safeParse({ ...base, channel: "EMAIL" }).success).toBe(false);
  expect(broadcastSchema.safeParse({ ...base, body: "hi" }).success).toBe(false);
});

test("with the filters off it needs pasted numbers", () => {
  expect(broadcastSchema.safeParse({ ...base, useFilters: false }).success).toBe(false);
  expect(broadcastSchema.safeParse({ ...base, useFilters: false, numbers: "9876543210" }).success).toBe(true);
  expect(broadcastPreviewSchema.safeParse({ useFilters: false, numbers: "  ", body: "Hello there" }).success).toBe(false);
});
