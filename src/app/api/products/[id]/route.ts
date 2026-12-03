import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateProductSchema } from "@/features/products/schemas";
import { toProductItem } from "../item";

// Edits a product or switches it active / inactive. Products are never deleted (loans point at them); deactivate one to hide it from pickers. Admin only.
export const PATCH = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const parsed = updateProductSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid product" }, { status: 400 });

  const current = await prisma.product.findUnique({ where: { id }, select: { id: true } });
  if (!current) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const updated = await prisma.product.update({ where: { id }, data: parsed.data, include: { _count: { select: { loans: true } } } });
  await logAudit(auth.user.id, "product.update", "Product", id, { fields: Object.keys(parsed.data) });
  return NextResponse.json({ product: toProductItem(updated) });
};
