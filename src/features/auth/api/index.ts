import { api } from "@/lib/axios";
import type { AuthResponse } from "../types";
import type { ChangePasswordInput, SetPasswordInput, SignInInput } from "../schemas";

// Changes the signed-in user's password after checking the current one.
export const changePassword = async (input: ChangePasswordInput) => {
  const { data } = await api.post<{ ok: true }>("/auth/change-password", input);
  return data;
};

// Signs a user in; the server sets the httpOnly session cookie.
export const signIn = async (input: SignInInput) => {
  const { data } = await api.post<AuthResponse>("/auth/sign-in", input);
  return data;
};


// Fetches the currently signed-in user.
export const getMe = async () => {
  const { data } = await api.get<AuthResponse>("/auth/me");
  // The softphone rides along on the user so one cached /auth/me serves both.
  return { ...data.user, softphone: data.softphone ?? null };
};

// Ends the session; the server clears the cookie.
export const signOut = async () => {
  await api.post("/auth/sign-out");
};

// Sets the signed-in user's own password on first login (no current password needed).
export const setPassword = async (input: SetPasswordInput) => {
  const { data } = await api.post<{ ok: true }>("/auth/set-password", input);
  return data;
};
