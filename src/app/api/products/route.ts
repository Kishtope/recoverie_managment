import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { productSchema } from "@/features/products/schemas";
import { toProductItem } from "./item";

// Lists products for pickers and filters (active only). Admin can add ?all=1 to include inactive ones for the Products page. Any signed-in user can read.
export const GET = async (req: Request) => {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const all = auth.user.role === "ADMIN" && new URL(req.url).searchParams.get("all") === "1";
  const rows = await prisma.product.findMany({
    where: all ? {} : { active: true },
    orderBy: [{ active: "desc" }, { code: "asc" }],
    include: { _count: { select: { loans: true } } },
  });
  return NextResponse.json({ items: rows.map(toProductItem) });
};

// Creates a product. Codes are unique because imports and filters use them. Admin only.
export const POST = async (req: Request) => {
  const auth = await requireUser(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const parsed = productSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid product" }, { status: 400 });
  const v = parsed.data;

  const clash = await prisma.product.findUnique({ where: { code: v.code }, select: { id: true } });
  if (clash) return NextResponse.json({ error: "A product with this code already exists" }, { status: 409 });

  const created = await prisma.product.create({
    data: { code: v.code, name: v.name, value: v.value ?? null, active: v.active ?? true },
    include: { _count: { select: { loans: true } } },
  });
  await logAudit(auth.user.id, "product.create", "Product", created.id, { code: created.code });
  return NextResponse.json({ product: toProductItem(created) }, { status: 201 });
};
