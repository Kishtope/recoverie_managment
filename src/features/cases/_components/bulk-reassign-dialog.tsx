"use client";

import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAgencyOptions } from "@/features/agencies/hooks/use-agency-options";
import { useGetProducts } from "@/features/products/hooks/use-products";
import { useScopeAgents } from "@/features/team/hooks/use-scope-agents";
import { agentTakesProduct } from "@/lib/product-fit";
import { useBulkReassign } from "../hooks/use-bulk-reassign";
import { bulkReassignSchema } from "../schemas";

/**
 * @component BulkReassignDialog
 * @description Moves the selected cases to one agent inside the caller's scope. Same idea as ReassignDialog but for many cases at once;
 * cases that cannot move are skipped and named in the result toast.
 * @param loanIds The selected case ids.
 * @param productIds Product ids of the selected cases that are known on screen (null = a case with no product); only agents who can take every one are offered.
 * @param allowAgency Admin / Manager only: adds the Agency option that spreads the cases across one agency's members.
 * @param onDone Called after a successful move (the page clears its selection).
 */
export const BulkReassignDialog = ({
  loanIds,
  productIds = [],
  allowAgency = false,
  open,
  onOpenChange,
  onDone,
}: {
  loanIds: string[];
  productIds?: (string | null)[];
  allowAgency?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) => {
  const { data: agents, isPending: loadingAgents } = useScopeAgents(open);
  const { data: products } = useGetProducts();
  const { data: agencies, isPending: loadingAgencies } = useAgencyOptions(open && allowAgency);
  const { mutate, isPending } = useBulkReassign();
  // Move to one agent, or spread across an agency's members.
  const [mode, setMode] = useState<"agent" | "agency">("agent");
  const [agencyId, setAgencyId] = useState("");
  // Product picked to narrow the agent list ("all" = no narrowing).
  const [productId, setProductId] = useState("all");
  const [agentId, setAgentId] = useState("");
  const [error, setError] = useState("");

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setAgentId("");
      setProductId("all");
      setMode("agent");
      setAgencyId("");
      setError("");
    }
    onOpenChange(next);
  };

  // A picked product lists only agents who hold it; otherwise agents who can take every selected case's product.
  const agentOptions = (agents ?? [])
    .filter((a) => (productId === "all" ? productIds.every((pid) => agentTakesProduct(a.products.map((p) => p.id), pid)) : a.products.some((p) => p.id === productId)))
    .map((a) => ({ value: a.id, label: a.name }));

  // Changing the product clears the agent when they no longer hold it.
  const changeProduct = (value: string) => {
    setProductId(value);
    const still = (agents ?? []).some((a) => a.id === agentId && (value === "all" || a.products.some((p) => p.id === value)));
    if (!still) setAgentId("");
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const agency = mode === "agency";
    const parsed = bulkReassignSchema.safeParse(agency ? { loanIds, agencyId: agencyId || undefined } : { loanIds, agentId: agentId || undefined });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Choose an agent");
    setError("");
    if (agency) {
      const agencyName = agencies?.find((a) => a.id === agencyId)?.name ?? "the agency";
      return mutate({ loanIds, agencyId, agencyName }, { onSuccess: () => { handleOpenChange(false); onDone(); } });
    }
    const agentName = agents?.find((a) => a.id === agentId)?.name ?? "the new agent";
    mutate({ loanIds, agentId, agentName }, { onSuccess: () => { handleOpenChange(false); onDone(); } });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={`Reassign ${loanIds.length} ${loanIds.length === 1 ? "case" : "cases"}`}
      description="The selected cases move to the agent you choose. History stays; each old allocation is kept as a record."
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="bulk-reassign-form" disabled={isPending || (mode === "agency" ? loadingAgencies : loadingAgents)}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Reassigning…" : "Reassign"}
          </Button>
        </>
      }
    >
      <form id="bulk-reassign-form" onSubmit={onSubmit} className="pb-4">
        <FieldGroup>
          {allowAgency && (
            <Tabs value={mode} onValueChange={(v) => { setMode(v as "agent" | "agency"); setError(""); }}>
              <TabsList aria-label="Reassign to">
                <TabsTrigger value="agent">Agent</TabsTrigger>
                <TabsTrigger value="agency">Agency</TabsTrigger>
              </TabsList>
            </Tabs>
          )}

          {mode === "agency" ? (
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor="bulk-reassign-agency">Agency</FieldLabel>
              <FormSelect
                id="bulk-reassign-agency"
                value={agencyId}
                onChange={setAgencyId}
                invalid={!!error}
                disabled={loadingAgencies}
                placeholder={loadingAgencies ? "Loading agencies…" : "Choose an agency"}
                options={(agencies ?? []).map((a) => ({ value: a.id, label: a.name }))}
              />
              <FieldDescription>
                {(agencies ?? []).find((a) => a.id === agencyId) ? `${(agencies ?? []).find((a) => a.id === agencyId)?.members} active members will share these cases. ` : ""}
                Cases outside the agency&apos;s branches or over its case limit are skipped.
              </FieldDescription>
              {error && <FieldError>{error}</FieldError>}
            </Field>
          ) : (
            <>
          <Field>
            <FieldLabel htmlFor="bulk-reassign-product">Product</FieldLabel>
            <FormSelect
              id="bulk-reassign-product"
              value={productId}
              onChange={changeProduct}
              options={[{ value: "all", label: "All products" }, ...(products ?? []).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))]}
            />
            <FieldDescription>Pick a product to list only the agents who hold it.</FieldDescription>
          </Field>

          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="bulk-reassign-agent">New agent</FieldLabel>
            <FormSelect
              id="bulk-reassign-agent"
              value={agentId}
              onChange={setAgentId}
              invalid={!!error}
              disabled={loadingAgents}
              placeholder={loadingAgents ? "Loading agents…" : "Choose an agent"}
              options={agentOptions}
            />
            <FieldDescription>Only agents who can take the selected cases&apos; products are listed; any case an agent cannot take is skipped.</FieldDescription>
            {error && <FieldError>{error}</FieldError>}
          </Field>
            </>
          )}
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
