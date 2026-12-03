import { afterEach, expect, test } from "bun:test";
import { getMessagingProvider } from "./index";

const original = process.env.MESSAGING_PROVIDER;
afterEach(() => {
  if (original === undefined) delete process.env.MESSAGING_PROVIDER;
  else process.env.MESSAGING_PROVIDER = original;
});

test("the mock provider is the default, sends fine and rejects numbers ending 0000", async () => {
  delete process.env.MESSAGING_PROVIDER;
  const p = getMessagingProvider();
  expect(p.name).toBe("MOCK");
  await expect(p.send({ channel: "SMS", to: "9876543210", text: "hi" })).resolves.toBeUndefined();
  await expect(p.send({ channel: "SMS", to: "9876540000", text: "hi" })).rejects.toThrow("rejected");
});

test("the real provider fails loudly until a vendor is connected, and an unknown name is an error", async () => {
  process.env.MESSAGING_PROVIDER = "real";
  await expect(getMessagingProvider().send({ channel: "WHATSAPP", to: "9876543210", text: "hi" })).rejects.toThrow("not configured");
  process.env.MESSAGING_PROVIDER = "carrier-pigeon";
  expect(() => getMessagingProvider()).toThrow("Unknown MESSAGING_PROVIDER");
});
