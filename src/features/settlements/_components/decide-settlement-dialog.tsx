"use client";

import { FormDialog } from "@/components/form-dialog";
import { DatePicker } from "@/components/date-picker";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { SETTLEMENT_MAX_VALIDITY_DAYS } from "@/lib/constants";
import { addDays, todayIst } from "@/lib/dates";
import { formatInr } from "@/lib/format";
import { useState } from "react";
import { useDecideSettlement } from "../hooks/use-decide-settlement";
import { decideSettlementSchema } from "../schemas";
import type { SettlementItem } from "../types";

// What the dialog needs of an offer, so it works for a case-page item and for a Settlements-page row alike.
type Decidable = Pick<SettlementItem, "id" | "requestedAmount" | "waiverAmount" | "waiverPct" | "defaultValidTill">;

/**
 * @component DecideSettlementDialog
 * @description Confirms approving or rejecting a settlement, with an optional note the agent will see. Approving also asks for the
 * last day the customer may pay (pre-filled from the Admin's default validity, editable).
 * @param target The offer and decision being confirmed, or null to keep the dialog closed.
 */
export const DecideSettlementDialog = ({
  loanId,
  target,
  onClose,
}: {
  loanId: string;
  target: { item: Decidable; decision: "APPROVED" | "REJECTED" } | null;
  onClose: () => void;
}) => {
  const { mutate, isPending } = useDecideSettlement();
  const [error, setError] = useState("");
  // Deadline the approver picked; null means "use the pre-filled default".
  const [picked, setPicked] = useState<string | null>(null);
  const approving = target?.decision === "APPROVED";
  const today = todayIst();
  const validTill = picked ?? target?.item.defaultValidTill ?? "";
  // Closes the dialog and forgets the picked deadline so the next offer starts from its own default.
  const close = () => {
    setPicked(null);
    setError("");
    onClose();
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!target) return;
    const note = String(new FormData(e.currentTarget).get("note") ?? "");
    const parsed = decideSettlementSchema.safeParse({ decision: target.decision, note, validTill: approving ? validTill : undefined });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check the note");
    setError("");
    mutate({ loanId, settlementId: target.item.id, ...parsed.data }, { onSuccess: close });
  };

  return (
    <FormDialog
      open={!!target}
      onOpenChange={(open) => !open && close()}
      title={approving ? "Approve this settlement?" : "Reject this settlement?"}
      description={target ? `The customer would pay ${formatInr(target.item.requestedAmount)} and ${formatInr(target.item.waiverAmount)} (${target.item.waiverPct}%) is waived.` : undefined}
      className="sm:max-w-md"
      footer={
        <>
          <Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="submit" form="decide-settlement-form" variant={approving ? "default" : "destructive"} disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            {approving ? "Approve" : "Reject"}
          </Button>
        </>
      }
    >
      <form id="decide-settlement-form" onSubmit={onSubmit} className="pb-4">
        <FieldGroup>
          {approving && (
            <Field>
              <FieldLabel>Valid till</FieldLabel>
              <DatePicker value={validTill} onChange={setPicked} min={today} max={addDays(today, SETTLEMENT_MAX_VALIDITY_DAYS)} />
              <FieldDescription>The last day the customer can pay. After this the offer expires.</FieldDescription>
            </Field>
          )}
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="decision-note">Note (optional)</FieldLabel>
            <Textarea id="decision-note" name="note" rows={3} aria-invalid={!!error} />
            {error && <FieldError>{error}</FieldError>}
          </Field>
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
