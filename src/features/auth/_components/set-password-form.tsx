"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { AppLoadingScreen } from "@/components/app-loading-screen";
import { setPasswordSchema } from "../schemas";
import { useMe } from "../hooks/use-me";
import { useSetPassword } from "../hooks/use-set-password";
import { PasswordInput } from "./password-input";

/**
 * @component SetPasswordForm
 * @description First-login card (New password + Confirm password). Users who don't need it are sent to the dashboard.
 */
export const SetPasswordForm = () => {
  const router = useRouter();
  const { data: me, isPending, isError } = useMe();
  const { mutate, isPending: isSaving } = useSetPassword();
  // Per-field validation messages from the zod schema.
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Not needed (flag already cleared) -> dashboard; session gone -> sign-in.
  useEffect(() => {
    if (isError) router.replace("/sign-in");
    else if (me && !me.mustChangePassword && !isSaving) router.replace("/");
  }, [me, isError, isSaving, router]);

  if (isPending || isError || !me?.mustChangePassword) return <AppLoadingScreen />;

  const onSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = setPasswordSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    mutate(parsed.data, { onSuccess: () => router.replace("/") });
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Set your password</CardTitle>
        <CardDescription>Choose a new password to continue.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.newPassword}>
              <FieldLabel htmlFor="newPassword">New password</FieldLabel>
              <PasswordInput id="newPassword" name="newPassword" autoComplete="new-password" placeholder="At least 8 characters" aria-invalid={!!errors.newPassword} />
              {errors.newPassword && <FieldError>{errors.newPassword}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.confirmPassword}>
              <FieldLabel htmlFor="confirmPassword">Confirm password</FieldLabel>
              <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} />
              {errors.confirmPassword && <FieldError>{errors.confirmPassword}</FieldError>}
            </Field>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Spinner data-icon="inline-start" />}
              {isSaving ? "Saving…" : "Set password"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
};
