import type { Role } from "@/generated/prisma/client";

// Signed-in user returned by /auth/me (role/access come from the DB on every call; never includes the password hash).
export type AuthUser = {
  id: string;
  name: string;
  email: string | null;
  role: Role;
  mustChangePassword: boolean;
  agency: { id: string; name: string } | null;
  access: { company: string; branch: string }[];
  // Provider browser phone to embed (agents only); filled in by getMe from the /auth/me response.
  softphone?: { url: string; origin: string } | null;
};

// `softphone` is the provider's browser phone page to embed (agents only), or null.
export type AuthResponse = { user: AuthUser; softphone?: { url: string; origin: string } | null };
