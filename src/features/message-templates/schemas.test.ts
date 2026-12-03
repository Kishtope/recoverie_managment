import { expect, test } from "bun:test";
import { messageTemplateSchema, updateMessageTemplateSchema } from "./schemas";

const base = { name: "EMI reminder", body: "Hi {name}, your EMI is due." };

test("tags are trimmed, de-duplicated ignoring case and capped", () => {
  const ok = messageTemplateSchema.safeParse({ ...base, tags: ["PTP", " ptp ", "Reminder"] });
  expect(ok.success && ok.data.tags).toEqual(["PTP", "Reminder"]);
  expect(messageTemplateSchema.safeParse({ ...base, tags: Array.from({ length: 9 }, (_, i) => `t${i}`) }).success).toBe(false);
  expect(messageTemplateSchema.safeParse({ ...base, tags: ["x".repeat(21)] }).success).toBe(false);
  expect(messageTemplateSchema.safeParse({ ...base, tags: [""] }).success).toBe(false);
});

test("description, tags and the admin-only flag are optional and can be changed alone", () => {
  expect(messageTemplateSchema.safeParse(base).success).toBe(true);
  expect(messageTemplateSchema.safeParse({ ...base, description: "x".repeat(301) }).success).toBe(false);
  expect(updateMessageTemplateSchema.safeParse({ adminOnly: true }).success).toBe(true);
  expect(updateMessageTemplateSchema.safeParse({}).success).toBe(false);
});
