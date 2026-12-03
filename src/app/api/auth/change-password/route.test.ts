import { beforeEach, expect, mock, test } from "bun:test";

// Fake user row, captured updates and audit entries.
let storedHash = "";
const updates: Record<string, unknown>[] = [];
const audits: unknown[][] = [];
let signedIn = true;

mock.module("@/lib/auth", () => ({
  requireUser: async () =>
    signedIn ? { user: { id: "u1", name: "Asha", role: "AGENT" } } : { error: Response.json({ error: "Not signed in" }, { status: 401 }) },
}));
mock.module("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: async () => ({ passwordHash: storedHash }),
      update: async ({ data }: { data: Record<string, unknown> }) => (updates.push(data), {}),
    },
  },
}));
mock.module("@/lib/audit", () => ({ logAudit: async (...args: unknown[]) => audits.push(args) }));
const { hashPassword, verifyPassword } = await import("@/lib/password");
const { POST } = await import("./route");

const call = async (body: unknown) => (await POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }))) as Response;
const valid = { currentPassword: "old-password", newPassword: "new-password-1", confirmPassword: "new-password-1" };

beforeEach(async () => {
  storedHash = await hashPassword("old-password");
  updates.length = 0;
  audits.length = 0;
  signedIn = true;
});

test("signed-out callers get 401", async () => {
  signedIn = false;
  expect((await call(valid)).status).toBe(401);
});

test("a wrong current password is rejected and nothing changes", async () => {
  const res = await call({ ...valid, currentPassword: "nope-nope" });
  expect(res.status).toBe(400);
  expect((await res.json()).error).toBe("Current password is incorrect");
  expect(updates).toHaveLength(0);
});

test("invalid input (too short, mismatch, unchanged) is a 400", async () => {
  expect((await call({ ...valid, newPassword: "short", confirmPassword: "short" })).status).toBe(400);
  expect((await call({ ...valid, confirmPassword: "different-1" })).status).toBe(400);
  expect((await call({ ...valid, newPassword: "old-password", confirmPassword: "old-password" })).status).toBe(400);
  expect(updates).toHaveLength(0);
});

test("a valid change stores a new hash and writes an audit entry", async () => {
  const res = await call(valid);
  expect(res.status).toBe(200);
  expect(updates).toHaveLength(1);
  expect(await verifyPassword("new-password-1", updates[0].passwordHash as string)).toBe(true);
  expect(audits[0].slice(0, 4)).toEqual(["u1", "auth.password_change", "User", "u1"]);
});
