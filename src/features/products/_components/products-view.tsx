"use client";

import { useMemo, useState } from "react";
import { DataTable } from "@/components/data-table";
import { EntityContainer } from "@/components/entity-components/entity-container";
import { EntityEmptyView } from "@/components/entity-components/entity-empty-view";
import { EntityHeader } from "@/components/entity-components/entity-header";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { getErrorMessage } from "@/lib/get-error-message";
import { useUpdateProduct } from "../hooks/use-product-mutations";
import { useGetProducts } from "../hooks/use-products";
import type { ProductItem } from "../types";
import { ProductFormDialog } from "./product-form-dialog";
import { getProductColumns } from "./products-table";

/**
 * @component ProductsView
 * @description Admin page listing the loan product types (PPL, DPL, NPL...). Add, edit and activate / deactivate; the list is short, so it is one table with no search or paging.
 */
export const ProductsView = () => {
  const { data, isPending, isError, error } = useGetProducts(true);
  const update = useUpdateProduct();

  // The form dialog: a new product, or the one being edited.
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductItem | null>(null);

  const openForm = (p: ProductItem | null) => {
    setEditing(p);
    setFormOpen(true);
  };

  const columns = useMemo(
    () =>
      getProductColumns({
        onEdit: openForm,
        onToggle: (p) => update.mutate({ id: p.id, active: !p.active }),
        pendingId: update.isPending ? (update.variables?.id ?? null) : null,
      }),
    [update],
  );

  return (
    <EntityContainer header={<EntityHeader title="Products" description="Loan product types used to group and filter cases." newButtonLabel="New product" onNew={() => openForm(null)} />}>
      {isPending ? (
        <LoadingView message="Loading products…" />
      ) : isError ? (
        <ErrorView message={getErrorMessage(error, "Couldn't load products.")} />
      ) : data.length === 0 ? (
        <EntityEmptyView message="No products yet. Add one to start grouping cases." label="product" onNew={() => openForm(null)} />
      ) : (
        <DataTable columns={columns} rows={data} getRowKey={(p) => p.id} />
      )}
      <ProductFormDialog open={formOpen} onOpenChange={setFormOpen} product={editing} />
    </EntityContainer>
  );
};
