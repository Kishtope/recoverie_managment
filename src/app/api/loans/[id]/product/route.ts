import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { loanScopeWhere, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { setLoanProductSchema } from "@/features/products/schemas";

// Sets (or clears) the product of one case. Admin and Manager, for cases inside their scope; the product must be active.
export const PATCH = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = setLoanProductSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { productId } = parsed.data;

  const loan = await prisma.loan.findFirst({ where: { AND: [{ id }, loanScopeWhere(auth.user)] }, select: { id: true, productId: true } });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  if (productId) {
    const product = await prisma.product.findFirst({ where: { id: productId, active: true }, select: { id: true } });
    if (!product) return NextResponse.json({ error: "Choose an active product" }, { status: 400 });
  }

  await prisma.loan.update({ where: { id }, data: { productId } });
  await logAudit(auth.user.id, "loan.product.set", "Loan", id, { from: loan.productId, to: productId });
  return NextResponse.json({ ok: true });
};
