"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppLoadingScreen } from "@/components/app-loading-screen";
import { useMe } from "../hooks/use-me";

/**
 * @component AuthGate
 * @description Holds the app behind the logo-animation loading screen until /auth/me resolves; if it fails (session gone) sends the user to /sign-in, and a user who must set a password to /set-password.
 */
export const AuthGate = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  const { data: me, isPending, isError } = useMe();
  // Admin-set password not yet replaced: the app stays closed until /set-password is done.
  const mustChangePassword = !!me?.mustChangePassword;

  useEffect(() => {
    if (isError) router.replace("/sign-in");
    else if (mustChangePassword) router.replace("/set-password");
  }, [isError, mustChangePassword, router]);

  if (isPending || isError || mustChangePassword) return <AppLoadingScreen />;
  return children;
};
