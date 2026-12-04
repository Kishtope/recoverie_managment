"use client";

import { useState } from "react";
import { CameraIcon, IndianRupeeIcon } from "lucide-react";
import { DatePicker } from "@/components/date-picker";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { todayIst } from "@/lib/dates";
import { formatInr } from "@/lib/format";
import { useRecordFieldVisitOutcome } from "../hooks/use-field-visit-mutations";
import { FIELD_PAYMENT_MODES, FIELD_PAYMENT_MODE_LABELS, fieldVisitOutcomeSchema } from "../schemas";
import { FIELD_VISIT_OUTCOMES, FIELD_VISIT_OUTCOME_LABELS, type FieldVisitItem, type FieldVisitOutcome } from "../types";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

// The form body, mounted fresh for each visit (the dialog keys it on the visit id) so nothing typed for one customer leaks into the next.
const OutcomeForm = ({ visit, mutate, onDone }: { visit: FieldVisitItem; mutate: ReturnType<typeof useRecordFieldVisitOutcome>["mutate"]; onDone: () => void }) => {
  const today = todayIst();
  // Typed amounts stay as text so a half-typed number is never rewritten under the cursor.
  const [outcome, setOutcome] = useState<FieldVisitOutcome | "">("");
  const [collected, setCollected] = useState("");
  const [mode, setMode] = useState<string>("");
  const [ptpDate, setPtpDate] = useState("");
  const [ptpAmount, setPtpAmount] = useState("");
  const [remarks, setRemarks] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isMoney = outcome === "PAID" || outcome === "PART_PAID";
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v));

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = fieldVisitOutcomeSchema.safeParse({
      outcome: outcome || undefined,
      collectedAmount: isMoney ? num(collected) : undefined,
      paymentMode: isMoney ? mode || undefined : undefined,
      ptpDate: outcome === "PTP" ? ptpDate || undefined : undefined,
      ptpAmount: outcome === "PTP" ? num(ptpAmount) : undefined,
      remarks: remarks || undefined,
    });
    const found: Record<string, string> = {};
    if (!parsed.success) for (const i of parsed.error.issues) found[String(i.path[0] ?? "outcome")] ??= i.message;
    if (photo && photo.size > MAX_PHOTO_BYTES) found.photo = "The photo must be 5 MB or smaller";
    if (Object.keys(found).length || !parsed.success) {
      setErrors(found);
      return;
    }
    setErrors({});
    mutate({ id: visit.id, outcome: parsed.data, photo }, { onSuccess: onDone });
  };

  return (
    <form id="field-visit-outcome-form" onSubmit={onSubmit} noValidate className="pb-4">
      <FieldGroup>
        <Field data-invalid={!!errors.outcome}>
          <FieldLabel>What happened?</FieldLabel>
          <ToggleGroup variant="outline" className="flex-wrap" value={outcome ? [outcome] : []} onValueChange={(v) => v[0] && setOutcome(v[0] as FieldVisitOutcome)} aria-label="Visit outcome">
            {FIELD_VISIT_OUTCOMES.map((o) => (
              <ToggleGroupItem key={o} value={o}>{FIELD_VISIT_OUTCOME_LABELS[o]}</ToggleGroupItem>
            ))}
          </ToggleGroup>
          {errors.outcome && <FieldError>{errors.outcome}</FieldError>}
        </Field>

        {isMoney && (
          <>
            <Field data-invalid={!!errors.collectedAmount}>
              <FieldLabel htmlFor="collectedAmount">Amount collected</FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <IndianRupeeIcon />
                </InputGroupAddon>
                <InputGroupInput id="collectedAmount" inputMode="decimal" value={collected} onChange={(e) => setCollected(e.target.value)} aria-invalid={!!errors.collectedAmount} />
              </InputGroup>
              {visit.overdueAmount !== null && <FieldDescription>Overdue on this case: {formatInr(visit.overdueAmount)}</FieldDescription>}
              {errors.collectedAmount && <FieldError>{errors.collectedAmount}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.paymentMode}>
              <FieldLabel>Paid by</FieldLabel>
              <ToggleGroup variant="outline" value={mode ? [mode] : []} onValueChange={(v) => v[0] && setMode(v[0])} aria-label="Payment mode">
                {FIELD_PAYMENT_MODES.map((m) => (
                  <ToggleGroupItem key={m} value={m}>{FIELD_PAYMENT_MODE_LABELS[m]}</ToggleGroupItem>
                ))}
              </ToggleGroup>
              <FieldDescription>A receipt number is created when you save, and the money shows on the case at once.</FieldDescription>
              {errors.paymentMode && <FieldError>{errors.paymentMode}</FieldError>}
            </Field>
          </>
        )}

        {outcome === "PTP" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field data-invalid={!!errors.ptpDate} className="min-w-0">
              <FieldLabel>Promised date</FieldLabel>
              <DatePicker value={ptpDate} onChange={setPtpDate} min={today} />
              {errors.ptpDate && <FieldError>{errors.ptpDate}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.ptpAmount} className="min-w-0">
              <FieldLabel htmlFor="ptpAmount">Promised amount</FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <IndianRupeeIcon />
                </InputGroupAddon>
                <InputGroupInput id="ptpAmount" inputMode="decimal" value={ptpAmount} onChange={(e) => setPtpAmount(e.target.value)} aria-invalid={!!errors.ptpAmount} />
              </InputGroup>
              {errors.ptpAmount && <FieldError>{errors.ptpAmount}</FieldError>}
            </Field>
          </div>
        )}

        <Field data-invalid={!!errors.remarks}>
          <FieldLabel htmlFor="remarks">{outcome === "REFUSED_DISPUTE" ? "What did the customer say?" : "Remarks (optional)"}</FieldLabel>
          <Textarea id="remarks" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} aria-invalid={!!errors.remarks} />
          {errors.remarks && <FieldError>{errors.remarks}</FieldError>}
        </Field>

        <Field data-invalid={!!errors.photo}>
          <FieldLabel htmlFor="photo">
            <CameraIcon data-icon="inline-start" />
            Photo (optional)
          </FieldLabel>
          {/* capture opens the camera on a phone; on a computer it is an ordinary file picker. */}
          <Input id="photo" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} aria-invalid={!!errors.photo} />
          <FieldDescription>JPG, PNG or WEBP up to 5 MB, such as the place you visited.</FieldDescription>
          {errors.photo && <FieldError>{errors.photo}</FieldError>}
        </Field>
      </FieldGroup>
    </form>
  );
};

/**
 * @component FieldVisitOutcomeDialog
 * @description The field agent's outcome form for one visit: what happened, then only the fields that outcome needs (amount and mode when money was collected,
 * a date and amount for a promise), remarks and an optional photo. Validated with the same zod schema the API uses; the hook owns the toast.
 * @param visit The visit being recorded; the dialog is open while it is set.
 */
export const FieldVisitOutcomeDialog = ({ visit, onOpenChange }: { visit: FieldVisitItem | null; onOpenChange: (open: boolean) => void }) => {
  // One mutation shared by the form (which submits) and the footer button (which shows the spinner).
  const { mutate, isPending } = useRecordFieldVisitOutcome();
  return (
    <FormDialog
      open={!!visit}
      onOpenChange={onOpenChange}
      title={visit ? `Record visit: ${visit.customerName}` : "Record visit"}
      description={visit ? `${visit.agreementNo}${visit.area ? ` · ${visit.area}` : ""}` : undefined}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="field-visit-outcome-form" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Saving…" : "Save visit"}
          </Button>
        </>
      }
    >
      {visit && <OutcomeForm key={visit.id} visit={visit} mutate={mutate} onDone={() => onOpenChange(false)} />}
    </FormDialog>
  );
};
