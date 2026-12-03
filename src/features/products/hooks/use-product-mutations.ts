import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { bulkSetProduct, createProduct, setLoanProduct, updateProduct } from "../api";
import type { UpdateProductInput } from "../schemas";

// Adds a product, then refreshes the product lists.
export const useCreateProduct = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createProduct,
    mutationKey: ["create-product"],
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["get-products"] });
      toast.add({ title: "Product added", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't add product", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Edits a product or switches it active / inactive, then refreshes the lists. A call that sends only `active` gets the activate / deactivate toast.
export const useUpdateProduct = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: UpdateProductInput & { id: string }) => updateProduct(vars),
    mutationKey: ["update-product"],
    onSuccess: (_product, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-products"] });
      const onlyActive = vars.active !== undefined && Object.keys(vars).filter((k) => k !== "id").length === 1;
      toast.add({ title: onlyActive ? (vars.active ? "Product activated" : "Product deactivated") : "Product updated", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't update product", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Sets the product of one case, then refreshes that case and the Cases list.
export const useSetLoanProduct = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: setLoanProduct,
    mutationKey: ["set-loan-product"],
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-loan", vars.loanId] });
      queryClient.invalidateQueries({ queryKey: ["get-loans"] });
      toast.add({ title: "Product updated", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't set product", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Sets the product of many selected cases, then refreshes the Cases list.
export const useBulkSetProduct = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: bulkSetProduct,
    mutationKey: ["bulk-set-product"],
    onSuccess: ({ updated }) => {
      queryClient.invalidateQueries({ queryKey: ["get-loans"] });
      toast.add({ title: `Product set on ${updated} ${updated === 1 ? "case" : "cases"}`, type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't set product", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
