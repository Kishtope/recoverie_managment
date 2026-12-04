import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { logAudit } from "@/lib/audit";
import { setPasswordSchema } from "@/features/auth/schemas";

// First-login step: a user whose password was set by an admin chooses their own. No current-password field (they just signed in with it),
// but the new one must differ from it. Clears the mustChangePassword flag so the rest of the API opens up.
export const POST = async (req: Request) => {
  const auth = await requireUser(undefined, { allowPasswordChange: true });
  if ("error" in auth) return auth.error;
  if (!auth.user.mustChangePassword) {
    return NextResponse.json({ error: "Your password is already set" }, { status: 403 });
  }

  const parsed = setPasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { newPassword } = parsed.data;

  const row = await prisma.user.findUnique({ where: { id: auth.user.id }, select: { passwordHash: true } });
  if (!row) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (await verifyPassword(newPassword, row.passwordHash)) {
    return NextResponse.json({ error: "Choose a password different from the temporary one" }, { status: 400 });
  }

  await prisma.user.update({ where: { id: auth.user.id }, data: { passwordHash: await hashPassword(newPassword), mustChangePassword: false } });
  await logAudit(auth.user.id, "auth.password_set", "User", auth.user.id, {
    ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null,
  });
  return NextResponse.json({ ok: true });
};
