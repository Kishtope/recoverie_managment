"use client";

import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { useCreateProduct, useUpdateProduct } from "../hooks/use-product-mutations";
import { productSchema } from "../schemas";
import type { ProductItem } from "../types";

// Form text for the product being edited (or blank for a new one). The value stays a string while typing.
const toValues = (p: ProductItem | null) => ({ code: p?.code ?? "", name: p?.name ?? "", value: p?.value != null ? String(p.value) : "", active: p?.active ?? true });

/**
 * @component ProductFormDialog
 * @description Admin form that adds a loan product type (DCL, DPL, CDL...) or edits one. The code is fixed once created because imports refer to it.
 * @param product The product being edited, or null to add a new one.
 */
export const ProductFormDialog = ({ open, onOpenChange, product }: { open: boolean; onOpenChange: (open: boolean) => void; product: ProductItem | null }) => {
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const isPending = create.isPending || update.isPending;
  const [values, setValues] = useState(() => toValues(product));
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Fills the form from the product being edited (or blank) each time the dialog opens, so nothing stale carries over.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValues(toValues(product));
      setErrors({});
    }
  }

  const onSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const valueText = values.value.trim();
    const parsed = productSchema.safeParse({ code: values.code, name: values.name, value: valueText === "" ? null : Number(valueText), active: values.active });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? "form"), i.message])));
      return;
    }
    setErrors({});
    const done = { onSuccess: () => onOpenChange(false) };
    if (product) {
      const { code: _code, ...rest } = parsed.data;
      update.mutate({ id: product.id, ...rest }, done);
    } else create.mutate(parsed.data, done);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={product ? "Edit product" : "New product"}
      description="Products group loans (for example DCL, DPL, CDL). Set one on a case, in bulk, or with a product code column in an import, then filter the Cases list by it."
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="product-form" variant="accent" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Saving…" : product ? "Save changes" : "Add product"}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={onSubmit} className="w-full min-w-0 pb-4">
        <FieldGroup>
          <FieldSet>
            <FieldLegend>Product</FieldLegend>
            <Field data-invalid={!!errors.code}>
              <FieldLabel htmlFor="product-code">Code</FieldLabel>
              <Input id="product-code" value={values.code} disabled={!!product} onChange={(e) => setValues((v) => ({ ...v, code: e.target.value.toUpperCase() }))} placeholder="DCL" aria-invalid={!!errors.code} />
              {errors.code ? <FieldError>{errors.code}</FieldError> : product ? <FieldDescription>The code can't be changed after it is created.</FieldDescription> : null}
            </Field>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="product-name">Name</FieldLabel>
              <Input id="product-name" value={values.name} onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))} aria-invalid={!!errors.name} />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.value}>
              <FieldLabel htmlFor="product-value">Product value (optional)</FieldLabel>
              <Input id="product-value" inputMode="decimal" value={values.value} onChange={(e) => setValues((v) => ({ ...v, value: e.target.value }))} placeholder="0" aria-invalid={!!errors.value} />
              {errors.value && <FieldError>{errors.value}</FieldError>}
            </Field>
          </FieldSet>

          <FieldSet>
            <FieldLegend>Visibility</FieldLegend>
            <Field orientation="horizontal">
              <Switch id="product-active" checked={values.active} onCheckedChange={(active) => setValues((v) => ({ ...v, active }))} />
              <FieldLabel htmlFor="product-active">Active (shown in pickers and filters)</FieldLabel>
            </Field>
          </FieldSet>
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
