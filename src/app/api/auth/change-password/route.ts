import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { logAudit } from "@/lib/audit";
import { changePasswordSchema } from "@/features/auth/schemas";

// Lets a signed-in user replace their own password after proving they know the current one.
export const POST = async (req: Request) => {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = changePasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { currentPassword, newPassword } = parsed.data;

  const row = await prisma.user.findUnique({ where: { id: auth.user.id }, select: { passwordHash: true } });
  if (!row || !(await verifyPassword(currentPassword, row.passwordHash))) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
  }

  await prisma.user.update({ where: { id: auth.user.id }, data: { passwordHash: await hashPassword(newPassword) } });
  await logAudit(auth.user.id, "auth.password_change", "User", auth.user.id, {
    ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null,
  });
  return NextResponse.json({ ok: true });
};
