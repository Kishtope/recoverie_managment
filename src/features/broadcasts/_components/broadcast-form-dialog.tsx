"use client";

import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useGetMessageTemplates } from "@/features/message-templates/hooks/use-message-templates";
import { useGetProducts } from "@/features/products/hooks/use-products";
import { BRANCHES, COMPANIES } from "@/lib/constants";
import { DPD_FILTER_CHOICES, DPD_FILTER_LABELS } from "@/lib/dpd-bucket";
import { MESSAGE_PLACEHOLDERS } from "@/lib/message-template";
import { BROADCAST_CHANNELS } from "@/lib/messaging/types";
import { useCreateBroadcast, usePreviewBroadcast } from "../hooks/use-broadcasts";
import { broadcastSchema } from "../schemas";

const CHANNEL_OPTIONS = BROADCAST_CHANNELS.map((c) => ({ value: c, label: c === "SMS" ? "SMS" : "WhatsApp" }));
const COMPANY_OPTIONS = [{ value: "all", label: "All companies" }, ...COMPANIES.map((c) => ({ value: c, label: c }))];
const BRANCH_OPTIONS = [{ value: "all", label: "All branches" }, ...BRANCHES.map((b) => ({ value: b, label: b }))];
const DPD_OPTIONS = [{ value: "all", label: "Any DPD" }, ...DPD_FILTER_CHOICES.map((b) => ({ value: b, label: `DPD ${DPD_FILTER_LABELS[b]}` }))];

// Blank form: WhatsApp, no template, audience from the filters with none set (every open case) until the Admin narrows it.
const blank = { name: "", channel: "WHATSAPP", templateId: "", body: "", useFilters: true, company: "all", branch: "all", dpd: "all", productId: "all", numbers: "" };

/**
 * @component BroadcastFormDialog
 * @description Admin form for a new broadcast: name, channel, the message (type it or start from a template), and the audience: open cases by company / branch / DPD / product
 * and / or pasted customer numbers. "Check audience" counts who would be reached (and who is skipped, and why) before the broadcast is saved as a draft; sending is a separate step.
 */
export const BroadcastFormDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => {
  const create = useCreateBroadcast();
  const preview = usePreviewBroadcast();
  const { data: templates } = useGetMessageTemplates();
  const { data: products } = useGetProducts();
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof blank>(key: K, value: (typeof blank)[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    preview.reset(); // the earlier count no longer matches the form
  };

  // Starts each opening from a blank form so nothing stale carries over.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValues(blank);
      setErrors({});
      preview.reset();
    }
  }

  // The request body shared by the preview and the save: only filters that are set are sent.
  const toInput = () => ({
    name: values.name,
    channel: values.channel as "WHATSAPP" | "SMS",
    templateId: values.templateId || undefined,
    body: values.body,
    useFilters: values.useFilters,
    filters: Object.fromEntries(([["company", values.company], ["branch", values.branch], ["dpd", values.dpd], ["productId", values.productId]] as const).filter(([, v]) => v !== "all")),
    numbers: values.numbers,
  });

  // Validates with the same schema the API uses; returns the parsed body or shows the errors.
  const validate = (forPreview: boolean) => {
    const parsed = broadcastSchema.safeParse(toInput());
    const issues = parsed.success ? [] : parsed.error.issues.filter((i) => !forPreview || (i.path[0] !== "name" && i.path[0] !== "channel"));
    if (issues.length) {
      setErrors(Object.fromEntries(issues.map((i) => [String(i.path[0] ?? "form"), i.message])));
      return null;
    }
    setErrors({});
    return parsed.success ? parsed.data : toInput();
  };

  const onCheck = () => {
    const input = validate(true);
    if (input) preview.mutate({ useFilters: input.useFilters, filters: input.filters, numbers: input.numbers, body: input.body });
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = validate(false);
    if (input) create.mutate(input as never, { onSuccess: () => onOpenChange(false) });
  };

  const p = preview.data;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New broadcast"
      description="Send one message to many customers. It is saved as a draft first; check who it reaches, then send it from the list."
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="broadcast-form" variant="accent" disabled={create.isPending}>
            {create.isPending && <Spinner data-icon="inline-start" />}
            {create.isPending ? "Saving…" : "Save draft"}
          </Button>
        </>
      }
    >
      <form id="broadcast-form" onSubmit={onSubmit} className="w-full min-w-0 pb-4">
        <FieldGroup>
          <FieldSet>
            <FieldLegend>Broadcast</FieldLegend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="broadcast-name">Name</FieldLabel>
                <Input id="broadcast-name" value={values.name} onChange={(e) => set("name", e.target.value)} placeholder="December EMI reminder" aria-invalid={!!errors.name} />
                {errors.name && <FieldError>{errors.name}</FieldError>}
              </Field>
              <Field data-invalid={!!errors.channel}>
                <FieldLabel htmlFor="broadcast-channel">Channel</FieldLabel>
                <FormSelect id="broadcast-channel" value={values.channel} onChange={(v) => set("channel", v)} options={CHANNEL_OPTIONS} invalid={!!errors.channel} />
                {errors.channel && <FieldError>{errors.channel}</FieldError>}
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="broadcast-template">Start from a template (optional)</FieldLabel>
              <FormSelect
                id="broadcast-template"
                value={values.templateId}
                onChange={(id) => {
                  const t = templates?.find((x) => x.id === id);
                  setValues((v) => ({ ...v, templateId: id, body: t?.body ?? v.body }));
                  preview.reset();
                }}
                placeholder="Choose a template to copy its text"
                options={[{ value: "", label: "No template (type the message)" }, ...(templates ?? []).filter((t) => t.active).map((t) => ({ value: t.id, label: t.adminOnly ? `${t.name} (Admin only)` : t.name }))]}
              />
            </Field>
            <Field data-invalid={!!errors.body}>
              <FieldLabel htmlFor="broadcast-body">Message</FieldLabel>
              <Textarea id="broadcast-body" rows={5} value={values.body} onChange={(e) => set("body", e.target.value)} aria-invalid={!!errors.body} placeholder="Hi {name}, your EMI of {amount} on loan {agreementNo} is overdue. Please pay today." />
              <FieldDescription>Placeholders filled in per case: {MESSAGE_PLACEHOLDERS.map((x) => `{${x.key}}`).join(", ")}. Pasted numbers have no case, so a message with placeholders skips them.</FieldDescription>
              {errors.body && <FieldError>{errors.body}</FieldError>}
            </Field>
          </FieldSet>

          <FieldSet>
            <FieldLegend>Audience</FieldLegend>
            <Field orientation="horizontal">
              <Switch id="broadcast-use-filters" checked={values.useFilters} onCheckedChange={(on) => set("useFilters", on)} />
              <FieldLabel htmlFor="broadcast-use-filters">Open cases matching these filters (leave all on &quot;All&quot; for every open case)</FieldLabel>
            </Field>
            {values.useFilters && (
              <div className="grid gap-3 sm:grid-cols-2">
                <FormSelect value={values.company} onChange={(v) => set("company", v)} options={COMPANY_OPTIONS} />
                <FormSelect value={values.branch} onChange={(v) => set("branch", v)} options={BRANCH_OPTIONS} />
                <FormSelect value={values.dpd} onChange={(v) => set("dpd", v)} options={DPD_OPTIONS} />
                <FormSelect value={values.productId} onChange={(v) => set("productId", v)} options={[{ value: "all", label: "Any product" }, { value: "none", label: "No product" }, ...(products ?? []).map((x) => ({ value: x.id, label: x.code }))]} />
              </div>
            )}
            <Field data-invalid={!!errors.numbers}>
              <FieldLabel htmlFor="broadcast-numbers">Customer numbers (optional)</FieldLabel>
              <Textarea id="broadcast-numbers" rows={3} value={values.numbers} onChange={(e) => set("numbers", e.target.value)} placeholder={"One 10-digit mobile number per line\n9876543210"} aria-invalid={!!errors.numbers} />
              {errors.numbers && <FieldError>{errors.numbers}</FieldError>}
            </Field>
            <div className="flex flex-col gap-2">
              <div>
                <Button type="button" variant="outline" size="sm" disabled={preview.isPending} onClick={onCheck}>
                  {preview.isPending && <Spinner data-icon="inline-start" />}
                  {preview.isPending ? "Checking…" : "Check audience"}
                </Button>
              </div>
              {p && (
                <div className="flex flex-col gap-2 rounded-card border border-border p-3 text-sm">
                  <p>
                    <b className="tabular-nums">{p.sendable}</b> can be messaged · <b className="tabular-nums">{p.skipped}</b> skipped
                  </p>
                  {Object.entries(p.skippedReasons).map(([reason, n]) => (
                    <p key={reason} className="text-xs text-muted-foreground">
                      {n} skipped: {reason}
                    </p>
                  ))}
                  {p.invalidNumbers.length > 0 && <p className="text-xs text-destructive">Not valid mobile numbers (ignored): {p.invalidNumbers.join(", ")}</p>}
                  {p.sample.map((s, i) => (
                    <p key={i} className="rounded-md bg-muted/50 p-2 text-xs [overflow-wrap:anywhere]">
                      <span className="text-muted-foreground">
                        {s.customerName ?? "Pasted number"} · {s.mobile}:{" "}
                      </span>
                      {s.text}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </FieldSet>
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
