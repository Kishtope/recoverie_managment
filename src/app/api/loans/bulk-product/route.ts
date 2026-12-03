import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { loanScopeWhere, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { bulkProductSchema } from "@/features/products/schemas";

// Sets (or clears) the product of several selected cases. Only cases inside the caller's scope are changed; the count updated comes back. Admin and Manager.
export const POST = async (req: Request) => {
  const auth = await requireUser(["ADMIN", "MANAGER"]);
  if ("error" in auth) return auth.error;

  const parsed = bulkProductSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { loanIds, productId } = parsed.data;

  if (productId) {
    const product = await prisma.product.findFirst({ where: { id: productId, active: true }, select: { id: true } });
    if (!product) return NextResponse.json({ error: "Choose an active product" }, { status: 400 });
  }

  const inScope = await prisma.loan.findMany({ where: { AND: [{ id: { in: loanIds } }, loanScopeWhere(auth.user)] }, select: { id: true } });
  const ids = inScope.map((l) => l.id);
  if (ids.length) {
    await prisma.loan.updateMany({ where: { id: { in: ids } }, data: { productId } });
    await logAudit(auth.user.id, "loan.product.bulk_set", "Loan", undefined, { to: productId, updated: ids.length, loanIds: ids });
  }
  return NextResponse.json({ updated: ids.length });
};
