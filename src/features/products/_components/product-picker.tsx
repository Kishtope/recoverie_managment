"use client";

import { ChevronDownIcon, PackageIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useSetLoanProduct } from "../hooks/use-product-mutations";
import { useGetProducts } from "../hooks/use-products";
import type { ProductRef } from "../types";

/**
 * @component ProductPicker
 * @description Shows a case's product (DCL, DPL, CDL...) as a badge; when `canSet` is on it becomes a small menu that sets or clears the product.
 * @param product The case's current product, or null when none is set.
 * @param canSet Whether the viewer may change it (Admin / Manager on an active case).
 */
export const ProductPicker = ({ loanId, product, canSet, className }: { loanId: string; product: ProductRef | null; canSet: boolean; className?: string }) => {
  const { data: products } = useGetProducts();
  const { mutate, isPending } = useSetLoanProduct();

  if (!canSet) return product ? <Badge variant="outline" className={className}>{product.code}</Badge> : null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" variant="outline" className={cn("gap-1.5", className)} disabled={isPending} aria-label="Product" />}>
        {isPending ? <Spinner data-icon="inline-start" /> : <PackageIcon data-icon="inline-start" />}
        {product ? product.code : "No product"}
        <ChevronDownIcon data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          {(products ?? []).map((p) => (
            <DropdownMenuItem key={p.id} disabled={p.id === product?.id} onClick={() => mutate({ loanId, productId: p.id })}>
              {/* Code on top, name beneath in small muted text (skipped when the name just repeats the code). */}
              <div className="flex min-w-0 flex-col">
                <span className="font-medium">{p.code}</span>
                {p.name !== p.code && <span className="text-xs text-muted-foreground">{p.name}</span>}
              </div>
            </DropdownMenuItem>
          ))}
          {product && <DropdownMenuItem onClick={() => mutate({ loanId, productId: null })}>Clear product</DropdownMenuItem>}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
