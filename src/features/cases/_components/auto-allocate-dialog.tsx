"use client";

import { useState } from "react";
import { WandSparklesIcon } from "lucide-react";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { MultiCombobox } from "@/components/multi-combobox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAgencyOptions } from "@/features/agencies/hooks/use-agency-options";
import { useGetProducts } from "@/features/products/hooks/use-products";
import { useScopeAgents } from "@/features/team/hooks/use-scope-agents";
import { ALLOCATION_RULES, ALLOCATION_RULE_LABELS, type AllocationRule } from "@/lib/allocation-plan";
import { DPD_BUCKETS, DPD_BUCKET_LABELS } from "@/lib/dpd-bucket";
import { useAutoAllocate } from "../hooks/use-auto-allocate";
import { autoAllocateSchema } from "../schemas";

/**
 * @component AutoAllocateDialog
 * @description Admin / Manager tool that splits the unassigned cases between chosen people by a rule (equal count, overdue bucket, branch,
 * amount). "Allocate" does it straight away and the hook confirms how many cases were allocated.
 */
export const AutoAllocateDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => {
  const { data: agents, isPending: loadingAgents } = useScopeAgents(open);
  const { data: products } = useGetProducts();
  const { data: agencies, isPending: loadingAgencies } = useAgencyOptions(open);
  const { mutate, isPending } = useAutoAllocate();
  const [rule, setRule] = useState<AllocationRule>("EQUAL");
  const [bucket, setBucket] = useState<string>("all");
  // Products whose cases are allocated (empty = every product).
  const [productIds, setProductIds] = useState<string[]>([]);
  // Who gets the cases: chosen people, or every active member of one agency.
  const [mode, setMode] = useState<"people" | "agency">("people");
  const [agencyId, setAgencyId] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setPicked(new Set());
      setMode("people");
      setAgencyId("");
      setBucket("all");
      setProductIds([]);
      setError("");
    }
    onOpenChange(next);
  };

  // People who hold at least one selected product; with no product chosen, everyone.
  const visibleAgents = (agents ?? []).filter((a) => productIds.length === 0 || a.products.some((p) => productIds.includes(p.id)));

  // Changing products also drops already-picked people who no longer match.
  const changeProducts = (ids: string[]) => {
    setProductIds(ids);
    const allowed = new Set((agents ?? []).filter((a) => ids.length === 0 || a.products.some((p) => ids.includes(p.id))).map((a) => a.id));
    setPicked((prev) => new Set([...prev].filter((id) => allowed.has(id))));
  };

  const selectedAgency = (agencies ?? []).find((a) => a.id === agencyId);

  const changeRule = (value: string) => setRule(value as AllocationRule);

  // Validates with the API's schema, then allocates for real; the hook shows how many cases were allocated.
  const run = () => {
    const parsed = autoAllocateSchema.safeParse({ rule, bucket, productIds, ...(mode === "agency" ? { agencyId: agencyId || undefined } : { agentIds: [...picked] }) });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check the form");
    setError("");
    mutate(parsed.data, { onSuccess: () => handleOpenChange(false) });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Bulk-allocate cases"
      description="Splits the cases nobody holds yet between the people you choose, or across one agency's members. Cases that already have an owner are never moved."
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button>
          <Button type="button" disabled={isPending || (mode === "agency" ? loadingAgencies : loadingAgents)} onClick={run}>
            {isPending ? <Spinner data-icon="inline-start" /> : <WandSparklesIcon data-icon="inline-start" />}
            {isPending ? "Allocating…" : "Allocate"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6 pb-4">
        <FieldGroup>
          <Tabs value={mode} onValueChange={(v) => { setMode(v as "people" | "agency"); setError(""); }}>
            <TabsList className="w-full" aria-label="Allocate to">
              <TabsTrigger value="people">People</TabsTrigger>
              <TabsTrigger value="agency">Agency</TabsTrigger>
            </TabsList>
          </Tabs>

          <Field>
            <FieldLabel htmlFor="allocation-rule">Rule</FieldLabel>
            <FormSelect id="allocation-rule" value={rule} onChange={changeRule} options={ALLOCATION_RULES.map((r) => ({ value: r, label: ALLOCATION_RULE_LABELS[r].label }))} />
            <FieldDescription>{ALLOCATION_RULE_LABELS[rule].hint}</FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="allocation-dpd">DPD bucket</FieldLabel>
            <FormSelect
              id="allocation-dpd"
              value={bucket}
              onChange={setBucket}
              options={[{ value: "all", label: "All DPD" }, ...DPD_BUCKETS.map((b) => ({ value: b, label: DPD_BUCKET_LABELS[b] }))]}
            />
            <FieldDescription>Only cases in this days-past-due range are allocated; the rest stay unassigned.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="allocation-products">Products</FieldLabel>
            <MultiCombobox
              id="allocation-products"
              value={productIds}
              onChange={changeProducts}
              options={(products ?? []).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
              placeholder="All products"
              emptyLabel="No product matches"
              disabled={isPending}
            />
            <FieldDescription>Only cases of these products are allocated. Leave empty for every product.</FieldDescription>
          </Field>

          {mode === "agency" ? (
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor="allocation-agency">Agency</FieldLabel>
              <FormSelect
                id="allocation-agency"
                value={agencyId}
                onChange={setAgencyId}
                invalid={!!error}
                disabled={loadingAgencies || isPending}
                placeholder={loadingAgencies ? "Loading agencies…" : "Choose an agency"}
                options={(agencies ?? []).map((a) => ({ value: a.id, label: a.name }))}
              />
              <FieldDescription>
                {selectedAgency ? `${selectedAgency.members} active ${selectedAgency.members === 1 ? "member" : "members"} will share these cases. ` : ""}
                The agency&apos;s agreement dates, branches and case limit are respected.
              </FieldDescription>
              {error && <FieldError>{error}</FieldError>}
            </Field>
          ) : (
          <FieldSet data-invalid={!!error}>
            <FieldLegend>People</FieldLegend>
            <MultiCombobox
              id="allocation-people"
              value={[...picked]}
              onChange={(ids) => setPicked(new Set(ids))}
              options={visibleAgents.map((a) => ({ value: a.id, label: a.name }))}
              placeholder={loadingAgents ? "Loading people…" : "Search and choose people"}
              selectAllLabel="Select everyone"
              emptyLabel="No one matches"
              disabled={loadingAgents || isPending}
              invalid={!!error}
            />
            {productIds.length > 0 && <FieldDescription>Showing people who hold the selected products.</FieldDescription>}
            {error && <FieldError>{error}</FieldError>}
          </FieldSet>
          )}
        </FieldGroup>
      </div>
    </FormDialog>
  );
};
