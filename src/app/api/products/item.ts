import type { Product } from "@/generated/prisma/client";
import type { ProductItem } from "@/features/products/types";

// Shapes a product row (with its loan count) for the API.
export const toProductItem = (p: Product & { _count: { loans: number } }): ProductItem => ({
  id: p.id,
  code: p.code,
  name: p.name,
  value: p.value?.toNumber() ?? null,
  active: p.active,
  loanCount: p._count.loans,
});
