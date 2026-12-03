"use client";

import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { useBulkSetProduct } from "../hooks/use-product-mutations";
import { useGetProducts } from "../hooks/use-products";

// Option value for "clear the product" in the dropdown.
const NONE = "__none__";

/**
 * @component BulkProductDialog
 * @description Sets (or clears) the product of the selected cases in one go. Cases outside the caller's scope are left alone.
 * @param loanIds The selected case ids.
 * @param onDone Called after a successful update (the page clears its selection).
 */
export const BulkProductDialog = ({ loanIds, open, onOpenChange, onDone }: { loanIds: string[]; open: boolean; onOpenChange: (open: boolean) => void; onDone: () => void }) => {
  const { data: products, isPending: loadingProducts } = useGetProducts();
  const { mutate, isPending } = useBulkSetProduct();
  const [choice, setChoice] = useState("");
  const [error, setError] = useState("");

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setChoice("");
      setError("");
    }
    onOpenChange(next);
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!choice) return setError("Choose a product");
    setError("");
    mutate({ loanIds, productId: choice === NONE ? null : choice }, { onSuccess: () => { handleOpenChange(false); onDone(); } });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={`Set product on ${loanIds.length} ${loanIds.length === 1 ? "case" : "cases"}`}
      description="The selected cases all get the product you choose, replacing any product they have now."
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="bulk-product-form" disabled={isPending || loadingProducts}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Saving…" : "Set product"}
          </Button>
        </>
      }
    >
      <form id="bulk-product-form" onSubmit={onSubmit} className="pb-4">
        <FieldGroup>
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="bulk-product">Product</FieldLabel>
            <FormSelect
              id="bulk-product"
              value={choice}
              onChange={setChoice}
              invalid={!!error}
              disabled={loadingProducts}
              placeholder={loadingProducts ? "Loading products…" : "Choose a product"}
              options={[...(products ?? []).map((p) => ({ value: p.id, label: p.code })), { value: NONE, label: "No product (clear)" }]}
            />
            {error && <FieldError>{error}</FieldError>}
          </Field>
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
