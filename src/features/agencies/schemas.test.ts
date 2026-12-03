import { expect, test } from "bun:test";
import { createAgencySchema, updateAgencySchema } from "./schemas";

test("create needs only a name; blank optional text becomes null", () => {
  expect(createAgencySchema.safeParse({}).success).toBe(false);
  const parsed = createAgencySchema.safeParse({ name: "  Ajay Agency ", city: "", mobile: "", email: "" });
  expect(parsed.success).toBe(true);
  if (parsed.success) expect(parsed.data).toMatchObject({ name: "Ajay Agency", city: null, mobile: null, email: null });
});

test("mobile, email, commission and case cap are validated", () => {
  expect(createAgencySchema.safeParse({ name: "Ajay", mobile: "12345" }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", email: "not-an-email" }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", commissionPct: 101 }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", commissionPct: -1 }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", commissionPct: Number.NaN }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", maxActiveCases: 0 }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", maxActiveCases: 2.5 }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", mobile: "9876543210", commissionPct: 7.5, maxActiveCases: 500 }).success).toBe(true);
});

test("the agreement cannot end before it starts", () => {
  expect(createAgencySchema.safeParse({ name: "Ajay", agreementStart: "2026-12-10", agreementEnd: "2026-12-01" }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", agreementStart: "2026-12-01", agreementEnd: "2026-12-01" }).success).toBe(true);
  expect(createAgencySchema.safeParse({ name: "Ajay", agreementStart: null, agreementEnd: "2026-12-01" }).success).toBe(true);
});

test("coverage only accepts known companies and branches", () => {
  expect(createAgencySchema.safeParse({ name: "Ajay", access: [{ company: "AF", branch: "Indore" }] }).success).toBe(true);
  expect(createAgencySchema.safeParse({ name: "Ajay", access: [{ company: "XX", branch: "Indore" }] }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", access: [{ company: "AF", branch: "Nowhere" }] }).success).toBe(false);
});

test("update: nothing to change is an error, null clears, status must be known", () => {
  expect(updateAgencySchema.safeParse({}).success).toBe(false);
  expect(updateAgencySchema.safeParse({ ownerUserId: null, commissionPct: null }).success).toBe(true);
  expect(updateAgencySchema.safeParse({ status: "PAUSED" }).success).toBe(false);
  expect(updateAgencySchema.safeParse({ status: "INACTIVE" }).success).toBe(true);
});

test("a new owner needs a name, a valid email and an 8+ character password; mobile is optional", () => {
  const owner = { name: "Ravi Kumar", email: "RAVI@Example.com", mobile: "", password: "secret-123" };
  const parsed = createAgencySchema.safeParse({ name: "Ajay", newOwner: owner });
  expect(parsed.success).toBe(true);
  if (parsed.success) expect(parsed.data.newOwner).toMatchObject({ email: "ravi@example.com", mobile: null });
  expect(createAgencySchema.safeParse({ name: "Ajay", newOwner: { ...owner, password: "short" } }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", newOwner: { ...owner, email: "nope" } }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", newOwner: { ...owner, mobile: "123" } }).success).toBe(false);
});

test("an existing owner and a new owner together are rejected", () => {
  const owner = { name: "Ravi Kumar", email: "ravi@example.com", mobile: "", password: "secret-123" };
  expect(createAgencySchema.safeParse({ name: "Ajay", ownerUserId: "u1", newOwner: owner }).success).toBe(false);
  expect(createAgencySchema.safeParse({ name: "Ajay", ownerUserId: "u1" }).success).toBe(true);
});
