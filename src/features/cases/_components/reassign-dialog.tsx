"use client";

import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { useScopeAgents } from "@/features/team/hooks/use-scope-agents";
import { agentTakesProduct } from "@/lib/product-fit";
import { useReassignLoan } from "../hooks/use-reassign-loan";
import { reassignSchema } from "../schemas";

/**
 * @component ReassignDialog
 * @description Lets a Manager, Agency owner or Admin move a case to another agent inside their scope. Validated with the same zod schema the
 * API uses; the hook shows the toast and refreshes the case.
 * @param currentAgentId The agent who holds the case now (left out of the choices).
 * @param productId The case's product; only agents who hold it (or hold every product) are offered.
 */
export const ReassignDialog = ({
  loanId,
  currentAgentId,
  productId,
  open,
  onOpenChange,
}: {
  loanId: string;
  currentAgentId: string | null;
  productId?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const { data: agents, isPending: loadingAgents } = useScopeAgents(open);
  const { mutate, isPending } = useReassignLoan();
  const [agentId, setAgentId] = useState("");
  const [error, setError] = useState("");

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setAgentId("");
      setError("");
    }
    onOpenChange(next);
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = reassignSchema.safeParse({ agentId });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Choose an agent");
    setError("");
    const agentName = agents?.find((a) => a.id === agentId)?.name ?? "the new agent";
    mutate({ loanId, agentId, agentName }, { onSuccess: () => handleOpenChange(false) });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Reassign case"
      description="The case moves to the agent you choose. Its history stays; the old allocation is kept as a record."
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="reassign-form" disabled={isPending || loadingAgents}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Reassigning…" : "Reassign"}
          </Button>
        </>
      }
    >
      <form id="reassign-form" onSubmit={onSubmit} className="pb-4">
        <FieldGroup>
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="reassign-agent">New agent</FieldLabel>
            <FormSelect
              id="reassign-agent"
              value={agentId}
              onChange={setAgentId}
              invalid={!!error}
              disabled={loadingAgents}
              placeholder={loadingAgents ? "Loading agents…" : "Choose an agent"}
              options={(agents ?? []).filter((a) => a.id !== currentAgentId && agentTakesProduct(a.products.map((p) => p.id), productId)).map((a) => ({ value: a.id, label: a.name }))}
            />
            <FieldDescription>Only agents who can take this case's product are listed.</FieldDescription>
            {error && <FieldError>{error}</FieldError>}
          </Field>
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
