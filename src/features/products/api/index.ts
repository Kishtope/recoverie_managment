import { api } from "@/lib/axios";
import type { BulkProductInput, ProductInput, SetLoanProductInput, UpdateProductInput } from "../schemas";
import type { ProductItem } from "../types";

// Fetches the products; Admin can pass `all` to include inactive ones.
export const getProducts = async (all = false) => {
  const { data } = await api.get<{ items: ProductItem[] }>("/products", { params: all ? { all: 1 } : undefined });
  return data.items;
};

// Creates a product (Admin).
export const createProduct = async (body: ProductInput) => {
  const { data } = await api.post<{ product: ProductItem }>("/products", body);
  return data.product;
};

// Edits a product or switches it active / inactive (Admin); `id` is the path, the rest is the body.
export const updateProduct = async ({ id, ...body }: UpdateProductInput & { id: string }) => {
  const { data } = await api.patch<{ product: ProductItem }>(`/products/${id}`, body);
  return data.product;
};

// Sets (or clears) the product of one case.
export const setLoanProduct = async ({ loanId, ...body }: SetLoanProductInput & { loanId: string }) => {
  const { data } = await api.patch<{ ok: true }>(`/loans/${loanId}/product`, body);
  return data;
};

// Sets (or clears) the product of many cases at once.
export const bulkSetProduct = async (body: BulkProductInput) => {
  const { data } = await api.post<{ updated: number }>("/loans/bulk-product", body);
  return data;
};
