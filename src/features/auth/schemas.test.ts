import { expect, test } from "bun:test";
import { changePasswordSchema } from "./schemas";

const base = { currentPassword: "old-password", newPassword: "new-password-1", confirmPassword: "new-password-1" };

test("a valid change passes", () => {
  expect(changePasswordSchema.safeParse(base).success).toBe(true);
});

test("the new password needs 8+ characters", () => {
  expect(changePasswordSchema.safeParse({ ...base, newPassword: "short", confirmPassword: "short" }).success).toBe(false);
});

test("the new password must differ from the current one", () => {
  expect(changePasswordSchema.safeParse({ ...base, newPassword: "old-password", confirmPassword: "old-password" }).success).toBe(false);
});

test("the confirmation must match", () => {
  const parsed = changePasswordSchema.safeParse({ ...base, confirmPassword: "other-password" });
  expect(parsed.success).toBe(false);
  if (!parsed.success) expect(parsed.error.issues[0].path[0]).toBe("confirmPassword");
});
