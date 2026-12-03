"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { changePasswordSchema } from "../schemas";
import { useChangePassword } from "../hooks/use-change-password";
import { PasswordInput } from "./password-input";

/**
 * @component ChangePasswordForm
 * @description Card with current / new / confirm password fields for any signed-in user to update their own password.
 */
export const ChangePasswordForm = () => {
  const { mutate, isPending } = useChangePassword();
  // Per-field validation messages from the zod schema.
  const [errors, setErrors] = useState<Record<string, string>>({});

  const onSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const parsed = changePasswordSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    mutate(parsed.data, { onSuccess: () => form.reset() });
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Change password</CardTitle>
        <CardDescription>Enter your current password, then choose a new one of at least 8 characters.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.currentPassword}>
              <FieldLabel htmlFor="currentPassword">Current password</FieldLabel>
              <PasswordInput id="currentPassword" name="currentPassword" autoComplete="current-password" aria-invalid={!!errors.currentPassword} />
              {errors.currentPassword && <FieldError>{errors.currentPassword}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.newPassword}>
              <FieldLabel htmlFor="newPassword">New password</FieldLabel>
              <PasswordInput id="newPassword" name="newPassword" autoComplete="new-password" aria-invalid={!!errors.newPassword} />
              {errors.newPassword && <FieldError>{errors.newPassword}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.confirmPassword}>
              <FieldLabel htmlFor="confirmPassword">Confirm new password</FieldLabel>
              <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} />
              {errors.confirmPassword && <FieldError>{errors.confirmPassword}</FieldError>}
            </Field>
            <Button type="submit" disabled={isPending}>
              {isPending && <Spinner data-icon="inline-start" />}
              {isPending ? "Updating…" : "Update password"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
};
