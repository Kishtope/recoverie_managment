"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { InfoIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { DatePicker } from "@/components/date-picker";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DISPUTE_CATEGORIES, OUTCOME_CHOICES } from "@/lib/constants";
import { todayIst } from "@/lib/dates";
import { suggestFollowUp } from "@/lib/dispositions";
import { formatInr } from "@/lib/format";
import { useAddDisposition } from "../hooks/use-add-disposition";
import { buildDispositionSchema, MAX_PTP_INSTALMENTS } from "../schemas";
import type { OutcomeFormValues as Values, PtpRowValues } from "../types";
import type { Answers } from "./customer-query-card";

const EMPTY: Values = { choice: "", paidAmount: "", paymentDate: "", transactionRef: "", callbackTime: "", nextFollowUpOn: "", reason: "", category: "", remarks: "", voiceSource: "", voiceNote: "" };

// A new, empty row of the promise plan.
const EMPTY_ROW: PtpRowValues = { date: "", amount: "" };

// Empty text means "not filled"; otherwise the number (NaN is left to zod to reject).
const toNumber = (text: string) => (text.trim() === "" ? undefined : Number(text));

// A rupee amount field with the ₹ prefix.
const AmountInput = ({ id, value, onChange, invalid, label }: { id: string; value: string; onChange: (v: string) => void; invalid: boolean; label?: string }) => (
  <InputGroup>
    <InputGroupAddon>
      <InputGroupText>₹</InputGroupText>
    </InputGroupAddon>
    <InputGroupInput id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} aria-label={label} />
  </InputGroup>
);

/**
 * @component OutcomePanel
 * @description The compact "Log call outcome" form at the top of the case page's action column (no card of its own; the column gives it a title). The agent picks what
 * happened and only the fields that outcome needs appear. A follow-up date is suggested for outcomes that need one and can be changed (a
 * promise always follows up on the promised day). Saving records one interaction: the outcome plus the customer answers typed in the query card.
 * The same zod schema the API uses validates it; the hook shows the toast.
 * @param loanId The case the interaction belongs to.
 * @param overdueAmount Overdue amount, used to show what remains after a part payment.
 * @param notReachableCount Consecutive not-reachable outcomes so far, to show which attempt this would be.
 * @param answers Customer answers typed so far; the filled ones are saved with the outcome.
 * @param onSaved Called after a successful save (the page clears the answers and resets this form).
 * @param initialChoice Choice selected when the panel first mounts (a missed call opens it as "No answer"). The page remounts the panel (new key) to reseed it.
 * @param className Layout classes from the page.
 * @param footerTarget Element to render the Save row into (a dialog footer). Without it the row is pinned to the bottom of the form.
 */
export const OutcomePanel = ({
  loanId,
  overdueAmount,
  notReachableCount,
  answers,
  onSaved,
  initialChoice,
  className,
  footerTarget,
}: {
  loanId: string;
  overdueAmount: number | null;
  notReachableCount: number;
  answers: Answers;
  onSaved: () => void;
  initialChoice?: string;
  className?: string;
  footerTarget?: HTMLElement | null;
}) => {
  const { mutate, isPending } = useAddDisposition();
  const today = todayIst();
  const [values, setValues] = useState<Values>(() => ({ ...EMPTY, choice: initialChoice ?? "", nextFollowUpOn: initialChoice ? suggestFollowUp(initialChoice, today) : "" }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The promise as dated rows (a customer can promise a part today and the rest later); at least one row is always shown.
  const [plan, setPlan] = useState<PtpRowValues[]>([EMPTY_ROW]);
  // Once the agent picks a follow-up date themselves, changing the outcome no longer overwrites it with a suggestion.
  const [followUpTouched, setFollowUpTouched] = useState(false);

  const set = (field: keyof Values, value: string) => setValues((v) => ({ ...v, [field]: value }));
  // Edits one field of one promise row.
  const setRow = (index: number, field: keyof PtpRowValues, value: string) => setPlan((rows) => rows.map((r, i) => (i === index ? { ...r, [field]: value } : r)));

  // Changing the outcome keeps what was typed, and suggests a follow-up date unless the agent has chosen their own.
  const onChoiceChange = (choice: string) =>
    setValues((v) => ({ ...v, choice, nextFollowUpOn: followUpTouched ? v.nextFollowUpOn : suggestFollowUp(choice, today) }));

  const picked = OUTCOME_CHOICES.find((c) => c.value === values.choice);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!picked) {
      setErrors({ outcome: "Choose an outcome" });
      return;
    }
    // Only answers the agent actually filled in are saved; the server adds each question's text.
    const responses = Object.entries(answers)
      .filter(([, a]) => a.response.trim() !== "")
      .map(([questionId, a]) => ({ questionId, response: a.response, remarks: a.remarks || undefined }));
    const parsed = buildDispositionSchema().safeParse({
      outcome: picked.outcome,
      outcomeDetail: "detail" in picked ? picked.detail : undefined,
      ptpPlan: values.choice === "PTP" ? plan.map((r) => ({ date: r.date || undefined, amount: toNumber(r.amount) })) : undefined,
      voiceSource: values.voiceSource || undefined,
      voiceNote: values.voiceNote.trim() || undefined,
      paidAmount: toNumber(values.paidAmount),
      paymentDate: values.paymentDate || undefined,
      transactionRef: values.transactionRef || undefined,
      callbackTime: values.callbackTime || undefined,
      nextFollowUpOn: values.nextFollowUpOn || undefined,
      reason: values.reason || undefined,
      category: values.category || undefined,
      remarks: values.remarks || undefined,
      responses,
    });
    if (!parsed.success) {
      // Promise-row errors are keyed `ptpPlan.<row>.<field>`; everything else by its field name (first message wins).
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.length > 1 && i.path[0] === "ptpPlan" ? i.path.join(".") : String(i.path[0]), i.message]).reverse()));
      return;
    }
    setErrors({});
    mutate({ ...parsed.data, loanId }, { onSuccess: onSaved });
  };

  const c = values.choice;
  const planTotal = plan.reduce((sum, r) => sum + (toNumber(r.amount) || 0), 0);
  const paidNow = toNumber(values.paidAmount);
  // What would still be unpaid after this part payment (only shown once a valid amount is typed).
  const remaining = overdueAmount !== null && paidNow !== undefined && paidNow > 0 && !Number.isNaN(paidNow) ? Math.max(overdueAmount - paidNow, 0) : null;
  const answered = Object.values(answers).filter((a) => a.response.trim() !== "").length;
  // Needs a manager's attention rather than another call, so no follow-up date is asked for.
  const endsFollowUp = c === "REFUSED" || c === "DISPUTE";
  const showFollowUp = c === "PART_PAID" || c === "CALLBACK" || c === "NO_ANSWER" || c === "BUSY" || c === "OTHER";

  // The Save button sits outside the <form> when it lives in a dialog footer, so it points at the form by id.
  const saveRow = (
    <div className="flex w-full items-center gap-3">
      <Button type="submit" form="outcome-panel" variant="accent" disabled={isPending || !c} className="flex-1">
        {isPending && <Spinner data-icon="inline-start" />}
        {isPending ? "Saving…" : "Save outcome"}
      </Button>
      {answered > 0 && <span className="max-w-[45%] text-xs text-muted-foreground">{`${answered} ${answered === 1 ? "answer" : "answers"} saved with it`}</span>}
    </div>
  );

  const form = (
    <form id="outcome-panel" onSubmit={onSubmit} noValidate className={cn("flex scroll-mt-4 flex-col gap-3", className)}>
          <FieldGroup className="gap-3">
            <Field data-invalid={!!errors.outcome}>
              <FieldLabel id="outcome-label" className="sr-only">Result of the conversation</FieldLabel>
              <ToggleGroup
                aria-labelledby="outcome-label"
                variant="outline"
                size="sm"
                spacing={1}
                className="flex-wrap"
                value={c ? [c] : []}
                onValueChange={(v) => v[0] && onChoiceChange(v[0])}
              >
                {OUTCOME_CHOICES.map((o) => (
                  <ToggleGroupItem key={o.value} value={o.value} className="h-7 px-2 text-[13px]">
                    {o.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {errors.outcome && <FieldError>{errors.outcome}</FieldError>}
            </Field>

            {c === "PTP" && (
              <FieldSet className="gap-2">
                <FieldLegend variant="label">Promised payments</FieldLegend>
                {plan.map((row, i) => (
                  <Field key={i} data-invalid={!!errors[`ptpPlan.${i}.date`] || !!errors[`ptpPlan.${i}.amount`]}>
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <DatePicker value={row.date} onChange={(v) => setRow(i, "date", v)} min={today} placeholder="Pick the promised date" />
                      </div>
                      <div className="w-36 shrink-0">
                        <AmountInput id={`ptpAmount-${i}`} label={`Promised amount ${i + 1}`} value={row.amount} onChange={(v) => setRow(i, "amount", v)} invalid={!!errors[`ptpPlan.${i}.amount`]} />
                      </div>
                      {plan.length > 1 && (
                        <Button type="button" size="icon" variant="ghost" aria-label={`Remove promised date ${i + 1}`} onClick={() => setPlan((rows) => rows.filter((_, j) => j !== i))}>
                          <Trash2Icon />
                        </Button>
                      )}
                    </div>
                    {(errors[`ptpPlan.${i}.date`] || errors[`ptpPlan.${i}.amount`]) && <FieldError>{errors[`ptpPlan.${i}.date`] ?? errors[`ptpPlan.${i}.amount`]}</FieldError>}
                  </Field>
                ))}
                {errors.ptpPlan && <FieldError>{errors.ptpPlan}</FieldError>}
                <div className="flex items-center justify-between gap-2">
                  <Button type="button" size="sm" variant="outline" disabled={plan.length >= MAX_PTP_INSTALMENTS} onClick={() => setPlan((rows) => [...rows, EMPTY_ROW])}>
                    <PlusIcon data-icon="inline-start" />
                    Add another date
                  </Button>
                  {plan.length > 1 && <span className="text-sm text-muted-foreground">Total <strong className="font-semibold text-foreground">{formatInr(planTotal)}</strong></span>}
                </div>
                <FieldDescription>The case comes back to your follow-ups on the earliest date.</FieldDescription>
              </FieldSet>
            )}

            {(c === "PAID" || c === "PART_PAID") && (
              <>
                <Field data-invalid={!!errors.paidAmount}>
                  <FieldLabel htmlFor="paidAmount">{c === "PAID" ? "Amount paid" : "Paid amount"}</FieldLabel>
                  <AmountInput id="paidAmount" value={values.paidAmount} onChange={(v) => set("paidAmount", v)} invalid={!!errors.paidAmount} />
                  <FieldDescription>As told by the customer; the payment record confirms it.</FieldDescription>
                  {errors.paidAmount && <FieldError>{errors.paidAmount}</FieldError>}
                </Field>
                {c === "PART_PAID" && (
                  <p className="rounded-[14px] bg-muted px-3 py-2 text-sm">
                    Remaining amount: <strong className="font-semibold">{remaining === null ? "-" : formatInr(remaining)}</strong>
                  </p>
                )}
                <Field data-invalid={!!errors.paymentDate}>
                  <FieldLabel>Payment date</FieldLabel>
                  <DatePicker value={values.paymentDate} onChange={(v) => set("paymentDate", v)} max={today} placeholder="Pick the payment date" />
                  {errors.paymentDate && <FieldError>{errors.paymentDate}</FieldError>}
                </Field>
              </>
            )}

            {c === "PAID" && (
              <Field data-invalid={!!errors.transactionRef}>
                <FieldLabel htmlFor="transactionRef">Transaction reference (optional)</FieldLabel>
                <Input id="transactionRef" value={values.transactionRef} onChange={(e) => set("transactionRef", e.target.value)} placeholder="UPI / bank reference" maxLength={100} aria-invalid={!!errors.transactionRef} />
                {errors.transactionRef && <FieldError>{errors.transactionRef}</FieldError>}
              </Field>
            )}

            {c === "CALLBACK" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field data-invalid={!!errors.nextFollowUpOn} className="min-w-0">
                    <FieldLabel>Callback date</FieldLabel>
                    <DatePicker
                      value={values.nextFollowUpOn}
                      onChange={(v) => {
                        setFollowUpTouched(true);
                        set("nextFollowUpOn", v);
                      }}
                      min={today}
                      placeholder="Pick a date"
                    />
                    {errors.nextFollowUpOn && <FieldError>{errors.nextFollowUpOn}</FieldError>}
                  </Field>
                  <Field data-invalid={!!errors.callbackTime} className="min-w-0">
                    <FieldLabel htmlFor="callbackTime">Callback time</FieldLabel>
                    <Input id="callbackTime" type="time" value={values.callbackTime} onChange={(e) => set("callbackTime", e.target.value)} aria-invalid={!!errors.callbackTime} />
                    {errors.callbackTime && <FieldError>{errors.callbackTime}</FieldError>}
                  </Field>
                </div>
                <Field data-invalid={!!errors.reason}>
                  <FieldLabel htmlFor="reason">Reason (optional)</FieldLabel>
                  <Input id="reason" value={values.reason} onChange={(e) => set("reason", e.target.value)} placeholder="Why did the customer ask for a callback?" maxLength={500} aria-invalid={!!errors.reason} />
                  {errors.reason && <FieldError>{errors.reason}</FieldError>}
                </Field>
              </>
            )}

            {c === "REFUSED" && (
              <Field data-invalid={!!errors.reason}>
                <FieldLabel htmlFor="reason">Reason for refusing</FieldLabel>
                <Textarea id="reason" rows={2} value={values.reason} onChange={(e) => set("reason", e.target.value)} maxLength={500} aria-invalid={!!errors.reason} />
                {errors.reason && <FieldError>{errors.reason}</FieldError>}
              </Field>
            )}

            {c === "DISPUTE" && (
              <>
                <Field data-invalid={!!errors.category}>
                  <FieldLabel htmlFor="category">Dispute category</FieldLabel>
                  <FormSelect id="category" value={values.category} onChange={(v) => set("category", v)} invalid={!!errors.category} placeholder="Choose a category" options={DISPUTE_CATEGORIES.map((d) => ({ value: d, label: d }))} />
                  {errors.category && <FieldError>{errors.category}</FieldError>}
                </Field>
                <Field data-invalid={!!errors.reason}>
                  <FieldLabel htmlFor="reason">Dispute description</FieldLabel>
                  <Textarea id="reason" rows={3} value={values.reason} onChange={(e) => set("reason", e.target.value)} maxLength={500} aria-invalid={!!errors.reason} />
                  {errors.reason && <FieldError>{errors.reason}</FieldError>}
                </Field>
              </>
            )}

            {c === "NOT_INTERESTED" && (
              <Field data-invalid={!!errors.reason}>
                <FieldLabel htmlFor="reason">Reason (optional)</FieldLabel>
                <Input id="reason" value={values.reason} onChange={(e) => set("reason", e.target.value)} maxLength={500} aria-invalid={!!errors.reason} />
                {errors.reason && <FieldError>{errors.reason}</FieldError>}
              </Field>
            )}

            {(c === "NO_ANSWER" || c === "BUSY") && (
              <p className="flex items-start gap-2 rounded-[14px] bg-muted px-3 py-2 text-sm">
                <InfoIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>
                  Call attempt {notReachableCount + 1} in a row without reaching the customer. After a few, the case is flagged for a field visit.
                </span>
              </p>
            )}

            {showFollowUp && c !== "CALLBACK" && (
              <Field data-invalid={!!errors.nextFollowUpOn}>
                <FieldLabel>{c === "PART_PAID" ? "Follow up for the remaining amount" : c === "OTHER" ? "Follow up on (optional)" : "Try again on"}</FieldLabel>
                <DatePicker
                  value={values.nextFollowUpOn}
                  onChange={(v) => {
                    setFollowUpTouched(true);
                    set("nextFollowUpOn", v);
                  }}
                  min={today}
                  clearable={c !== "PART_PAID"}
                  placeholder="Pick a date"
                />
                <FieldDescription>Suggested for you; change it if the customer said otherwise.</FieldDescription>
                {errors.nextFollowUpOn && <FieldError>{errors.nextFollowUpOn}</FieldError>}
              </Field>
            )}

            {c === "PTP" && plan.some((r) => r.date) && <p className="text-sm text-muted-foreground">Follow-up is set for the earliest promised date. The promise stays pending until a payment is recorded.</p>}
            {endsFollowUp && <p className="text-sm text-muted-foreground">Your manager is told about this case. No follow-up is scheduled and calls are paused until they review it.</p>}

            {/* Optional: what the customer or the retailer said, shown in the Customer voice / Retailer voice follow-up tabs. */}
            <Field data-invalid={!!errors.voiceSource || !!errors.voiceNote}>
              <FieldLabel htmlFor="voiceSource">Voice (optional)</FieldLabel>
              {/* "None" (empty value) lets the agent clear the source again. */}
              <FormSelect
                id="voiceSource"
                value={values.voiceSource}
                onChange={(v) => set("voiceSource", v)}
                invalid={!!errors.voiceSource}
                placeholder="Who said it?"
                options={[{ value: "", label: "None" }, { value: "CUSTOMER", label: "Customer" }, { value: "RETAILER", label: "Retailer" }]}
              />
              <Textarea
                id="voiceNote"
                rows={2}
                className="min-h-14"
                placeholder="What did they say?"
                value={values.voiceNote}
                onChange={(e) => set("voiceNote", e.target.value)}
                maxLength={500}
                aria-label="Voice note"
                aria-invalid={!!errors.voiceNote}
              />
              {(errors.voiceSource || errors.voiceNote) && <FieldError>{errors.voiceSource ?? errors.voiceNote}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.remarks}>
              <FieldLabel htmlFor="remarks">Notes</FieldLabel>
              <Textarea id="remarks" rows={2} className="min-h-14" value={values.remarks} onChange={(e) => set("remarks", e.target.value)} maxLength={1000} aria-invalid={!!errors.remarks} />
              {errors.remarks && <FieldError>{errors.remarks}</FieldError>}
            </Field>

            {errors.responses && <FieldError>{errors.responses}</FieldError>}
          </FieldGroup>
    </form>
  );

  // `null` = the footer exists but has not mounted yet (render no Save row for that moment); `undefined` = no footer, pin the row inside the form.
  if (footerTarget !== undefined) {
    return (
      <>
        {form}
        {footerTarget && createPortal(saveRow, footerTarget)}
      </>
    );
  }
  return (
    <>
      {form}
      <div className="sticky bottom-0 bg-card pt-1">{saveRow}</div>
    </>
  );
};
