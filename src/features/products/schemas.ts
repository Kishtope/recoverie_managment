import { z } from "zod";

// Body of POST /api/products: a new product type. The code is what imports and filters use, so it is upper-cased and has no spaces.
export const productSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Enter a code (at least 2 characters)")
    .max(10, "Keep the code under 10 characters")
    .regex(/^[A-Z0-9_-]+$/, "Use letters, numbers, - or _ only"),
  name: z.string().trim().min(2, "Give the product a name").max(80, "Keep the name under 80 characters"),
  value: z.number({ error: "Enter a number" }).min(0, "Value can't be negative").max(100_000_000, "Value is too large").nullable().optional(),
  active: z.boolean().optional(),
});
export type ProductInput = z.input<typeof productSchema>;

// Body of PATCH /api/products/[id]: any of the fields above. The code is fixed once created because imports refer to it.
export const updateProductSchema = productSchema
  .omit({ code: true })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");
export type UpdateProductInput = z.input<typeof updateProductSchema>;

// Body of PATCH /api/loans/[id]/product: the product to set, or null to clear it.
export const setLoanProductSchema = z.object({ productId: z.string().min(1).nullable() });
export type SetLoanProductInput = z.input<typeof setLoanProductSchema>;

// Body of POST /api/loans/bulk-product: the same product for many cases at once.
export const bulkProductSchema = z.object({
  loanIds: z.array(z.string().min(1)).min(1, "Select at least one case").max(500, "At most 500 cases at a time"),
  productId: z.string().min(1).nullable(),
});
export type BulkProductInput = z.input<typeof bulkProductSchema>;
