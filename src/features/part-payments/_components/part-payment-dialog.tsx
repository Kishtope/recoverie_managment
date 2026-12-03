"use client";

import { useState } from "react";
import { IndianRupeeIcon } from "lucide-react";
import { DatePicker } from "@/components/date-picker";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { PAYMENT_MODES, PAYMENT_MODE_LABELS } from "@/features/payments/schemas";
import { addDays, todayIst } from "@/lib/dates";
import { formatInr } from "@/lib/format";
import { useCreatePartPayment } from "../hooks/use-create-part-payment";
import { createPartPaymentSchema } from "../schemas";

/**
 * @component PartPaymentDialog
 * @description Records that the customer agreed to pay in parts: the total agreed, what is paid now (saved as a normal payment with a receipt), and the date the rest is due.
 * The balance is worked out live (agreed minus paid now), never typed, so the figures cannot disagree. No waiver: the balance is owed in full. Validated with the same zod
 * schema the API uses; the hook shows the toast.
 * @param overdueAmount The case's overdue amount, offered as the starting value for the agreed amount.
 */
export const PartPaymentDialog = ({ loanId, overdueAmount, open, onOpenChange }: { loanId: string; overdueAmount: number | null; open: boolean; onOpenChange: (open: boolean) => void }) => {
  const { mutate, isPending } = useCreatePartPayment();
  const today = todayIst();
  // Typed amounts stay as text so a half-typed number is never rewritten under the cursor.
  const [agreed, setAgreed] = useState(overdueAmount ? String(overdueAmount) : "");
  const [paidNow, setPaidNow] = useState("");
  const [mode, setMode] = useState("UPI");
  // The rest is due a week from today unless the caller picks another day.
  const [nextPaymentOn, setNextPaymentOn] = useState(addDays(today, 7));
  const [remarks, setRemarks] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const agreedNum = agreed.trim() === "" ? NaN : Number(agreed);
  const paidNum = paidNow.trim() === "" ? 0 : Number(paidNow);
  // Shown only while both numbers are valid and leave something to pay.
  const balance = Number.isFinite(agreedNum) && Number.isFinite(paidNum) && agreedNum > paidNum ? Math.round((agreedNum - paidNum) * 100) / 100 : null;

  const handleOpenChange = (next: boolean) => {
    if (!next) setErrors({});
    onOpenChange(next);
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = createPartPaymentSchema.safeParse({
      agreedAmount: agreed.trim() === "" ? undefined : agreedNum,
      paidNow: paidNow.trim() === "" ? undefined : paidNum,
      mode: paidNum > 0 ? mode : undefined,
      nextPaymentOn,
      remarks: remarks || undefined,
    });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    mutate({ loanId, ...parsed.data }, { onSuccess: () => handleOpenChange(false) });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Part-payment plan"
      description="The customer pays part now or soon and the rest by a date. The balance is owed in full; nothing is waived."
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="part-payment-form" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Saving…" : "Save plan"}
          </Button>
        </>
      }
    >
      <form id="part-payment-form" onSubmit={onSubmit} noValidate className="pb-4">
        <FieldGroup>
          <Field data-invalid={!!errors.agreedAmount}>
            <FieldLabel htmlFor="agreedAmount">Total amount agreed</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <IndianRupeeIcon />
              </InputGroupAddon>
              <InputGroupInput id="agreedAmount" inputMode="decimal" value={agreed} onChange={(e) => setAgreed(e.target.value)} aria-invalid={!!errors.agreedAmount} />
            </InputGroup>
            <FieldDescription>Everything the customer will pay under this plan, including what is paid now.</FieldDescription>
            {errors.agreedAmount && <FieldError>{errors.agreedAmount}</FieldError>}
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field data-invalid={!!errors.paidNow} className="min-w-0">
              <FieldLabel htmlFor="paidNow">Paid now (optional)</FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <IndianRupeeIcon />
                </InputGroupAddon>
                <InputGroupInput id="paidNow" inputMode="decimal" value={paidNow} onChange={(e) => setPaidNow(e.target.value)} aria-invalid={!!errors.paidNow} />
              </InputGroup>
              {errors.paidNow && <FieldError>{errors.paidNow}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.mode} className="min-w-0">
              <FieldLabel htmlFor="mode">Paid by</FieldLabel>
              <FormSelect id="mode" value={mode} onChange={setMode} disabled={paidNum <= 0} invalid={!!errors.mode} options={PAYMENT_MODES.map((m) => ({ value: m, label: PAYMENT_MODE_LABELS[m] }))} />
              {errors.mode && <FieldError>{errors.mode}</FieldError>}
            </Field>
          </div>

          <p className="rounded-[14px] bg-muted px-3 py-2 text-sm tabular-nums">
            Balance still to pay: <strong className="font-semibold">{balance === null ? "-" : formatInr(balance)}</strong>
          </p>

          <Field data-invalid={!!errors.nextPaymentOn}>
            <FieldLabel>Balance due on</FieldLabel>
            <DatePicker value={nextPaymentOn} onChange={setNextPaymentOn} min={today} />
            {errors.nextPaymentOn && <FieldError>{errors.nextPaymentOn}</FieldError>}
          </Field>

          <Field data-invalid={!!errors.remarks}>
            <FieldLabel htmlFor="remarks">Remarks (optional)</FieldLabel>
            <Textarea id="remarks" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={500} aria-invalid={!!errors.remarks} />
            {errors.remarks && <FieldError>{errors.remarks}</FieldError>}
          </Field>
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
