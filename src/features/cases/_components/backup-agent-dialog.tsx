"use client";

import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { useScopeAgents } from "@/features/team/hooks/use-scope-agents";
import { useSetSecondaryAgent } from "../hooks/use-set-secondary-agent";

// Option value for "no backup agent" in the dropdown.
const NONE = "__none__";

/**
 * @component BackupAgentDialog
 * @description Lets a Manager, Agency owner or Admin pick (or remove) the case's backup agent: a second person who can see and work the case next to the primary agent.
 * @param primaryAgentId The agent who holds the case (left out of the choices).
 * @param currentBackupId The current backup agent, preselected.
 */
export const BackupAgentDialog = ({
  loanId,
  primaryAgentId,
  currentBackupId,
  open,
  onOpenChange,
}: {
  loanId: string;
  primaryAgentId: string | null;
  currentBackupId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const { data: agents, isPending: loadingAgents } = useScopeAgents(open);
  const { mutate, isPending } = useSetSecondaryAgent();
  const [choice, setChoice] = useState<string | null>(null);
  const [error, setError] = useState("");

  // The picked value, falling back to the current backup until the user changes it.
  const value = choice ?? currentBackupId ?? NONE;

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setChoice(null);
      setError("");
    }
    onOpenChange(next);
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (value === (currentBackupId ?? NONE)) return setError("Choose a different backup agent");
    setError("");
    const agentId = value === NONE ? null : value;
    const agentName = agents?.find((a) => a.id === agentId)?.name;
    mutate({ loanId, agentId, agentName }, { onSuccess: () => handleOpenChange(false) });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Backup agent"
      description="A backup agent sees this case and can call, log outcomes and record payments, next to the primary agent."
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="backup-agent-form" disabled={isPending || loadingAgents}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <form id="backup-agent-form" onSubmit={onSubmit} className="pb-4">
        <FieldGroup>
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="backup-agent">Backup agent</FieldLabel>
            <FormSelect
              id="backup-agent"
              value={value}
              onChange={setChoice}
              invalid={!!error}
              disabled={loadingAgents}
              placeholder={loadingAgents ? "Loading agents…" : "Choose an agent"}
              options={[{ value: NONE, label: "No backup agent" }, ...(agents ?? []).filter((a) => a.id !== primaryAgentId).map((a) => ({ value: a.id, label: a.name }))]}
            />
            {error ? <FieldError>{error}</FieldError> : <FieldDescription>Reports and the agent dashboard still credit the primary agent.</FieldDescription>}
          </Field>
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
