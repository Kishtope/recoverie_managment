"use client";

import { useState } from "react";
import { DatePicker } from "@/components/date-picker";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { todayIst } from "@/lib/dates";

// The inner form, mounted fresh whenever the dialog opens so the previous choice never carries over.
const AssignForm = ({
  agents,
  initialAgentId,
  initialDueOn,
  onSubmit,
}: {
  agents: { id: string; name: string }[];
  initialAgentId: string;
  initialDueOn: string;
  onSubmit: (value: { fieldAgentId: string | null; dueOn: string }) => void;
}) => {
  const [agentId, setAgentId] = useState(initialAgentId);
  const [dueOn, setDueOn] = useState(initialDueOn);
  return (
    <form
      id="assign-field-agent-form"
      noValidate
      className="pb-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ fieldAgentId: agentId || null, dueOn });
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="field-agent">Field agent</FieldLabel>
          <FormSelect
            id="field-agent"
            value={agentId}
            onChange={setAgentId}
            placeholder="Choose a field agent"
            options={[{ value: "", label: "Unassigned (decide later)" }, ...agents.map((a) => ({ value: a.id, label: a.name }))]}
          />
          {agents.length === 0 && <FieldDescription>There are no active field agents yet. The visit will wait in the queue until one is added.</FieldDescription>}
        </Field>
        <Field>
          <FieldLabel>Visit by</FieldLabel>
          <DatePicker value={dueOn} onChange={setDueOn} min={todayIst()} />
        </Field>
      </FieldGroup>
    </form>
  );
};

/**
 * @component AssignFieldAgentDialog
 * @description Picks a field agent and the day a visit is due. Used both to send a case to the field and to (re)assign a visit, so the caller supplies the title,
 * the button label, the field agents and what happens on submit. It makes no API calls itself.
 * @param agents Active field agents the caller may choose from.
 * @param initialAgentId The agent already on the visit ("" for none).
 * @param onSubmit Called with the chosen agent id (null = unassigned) and the due day.
 */
export const AssignFieldAgentDialog = ({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  pending,
  agents,
  initialAgentId = "",
  initialDueOn,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel: string;
  pending: boolean;
  agents: { id: string; name: string }[];
  initialAgentId?: string;
  initialDueOn?: string;
  onSubmit: (value: { fieldAgentId: string | null; dueOn: string }) => void;
}) => (
  <FormDialog
    open={open}
    onOpenChange={onOpenChange}
    title={title}
    description={description}
    className="sm:max-w-md"
    footer={
      <>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" form="assign-field-agent-form" disabled={pending}>
          {pending && <Spinner data-icon="inline-start" />}
          {pending ? "Saving…" : submitLabel}
        </Button>
      </>
    }
  >
    {open && <AssignForm agents={agents} initialAgentId={initialAgentId} initialDueOn={initialDueOn ?? todayIst()} onSubmit={onSubmit} />}
  </FormDialog>
);
