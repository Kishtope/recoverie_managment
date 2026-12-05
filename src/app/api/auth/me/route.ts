import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getTelephonyProvider } from "@/lib/telephony";

// Returns the signed-in user (role, access and agency come from the DB) for the sidebar and role checks.
export const GET = async () => {
  const auth = await requireUser(undefined, { allowPasswordChange: true });
  if ("error" in auth) return auth.error;
  // The browser softphone to embed, only for roles that place calls and only when the provider has one. No provider name or credentials.
  // A misconfigured TELEPHONY_PROVIDER must not break sign-in for everyone, so it just means "no softphone".
  let provider;
  try {
    provider = getTelephonyProvider();
  } catch {
    provider = null;
  }
  const softphone = provider?.softphone && ["AGENT", "CALLER"].includes(auth.user.role) ? provider.softphone : null;
  return NextResponse.json({ user: auth.user, softphone });
};
