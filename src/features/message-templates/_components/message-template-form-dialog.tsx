"use client";

import { useState } from "react";
import { XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { MESSAGE_PLACEHOLDERS } from "@/lib/message-template";
import { useCreateMessageTemplate, useUpdateMessageTemplate } from "../hooks/use-message-mutations";
import { messageTemplateSchema } from "../schemas";
import type { MessageTemplateItem } from "../types";

// Form text for the template being edited (or blank for a new one).
const toValues = (t: MessageTemplateItem | null) => ({
  name: t?.name ?? "",
  body: t?.body ?? "",
  description: t?.description ?? "",
  tags: t?.tags ?? [],
  adminOnly: t?.adminOnly ?? false,
  active: t?.active ?? true,
});

/**
 * @component MessageTemplateFormDialog
 * @description Admin form that adds a WhatsApp message template or edits one. Validated with the same zod schema the API uses; the hooks show the toast and refresh the lists.
 * Lists the placeholders ({name}, {amount}...) that are filled in when a caller sends it.
 * @param template The template being edited, or null to add a new one.
 */
export const MessageTemplateFormDialog = ({ open, onOpenChange, template }: { open: boolean; onOpenChange: (open: boolean) => void; template: MessageTemplateItem | null }) => {
  const create = useCreateMessageTemplate();
  const update = useUpdateMessageTemplate();
  const isPending = create.isPending || update.isPending;
  const [values, setValues] = useState(() => toValues(template));
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The tag being typed; Enter or a comma turns it into a chip.
  const [tagDraft, setTagDraft] = useState("");

  // Adds the typed tag (ignoring blanks and repeats), then clears the box.
  const addTag = () => {
    const t = tagDraft.trim().replace(/,$/, "").trim();
    if (t && !values.tags.some((x) => x.toLowerCase() === t.toLowerCase())) setValues((v) => ({ ...v, tags: [...v.tags, t] }));
    setTagDraft("");
  };

  // Fills the form from the template being edited (or blank) each time the dialog opens, so nothing stale carries over.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValues(toValues(template));
      setErrors({});
      setTagDraft("");
    }
  }

  const onSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // A tag still being typed counts too, so it isn't lost when the form is saved.
    const pending = tagDraft.trim().replace(/,$/, "").trim();
    const tags = pending && !values.tags.some((x) => x.toLowerCase() === pending.toLowerCase()) ? [...values.tags, pending] : values.tags;
    const parsed = messageTemplateSchema.safeParse({ ...values, tags });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? "form"), i.message])));
      return;
    }
    setErrors({});
    const done = { onSuccess: () => onOpenChange(false) };
    if (template) update.mutate({ id: template.id, ...parsed.data }, done);
    else create.mutate(parsed.data, done);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={template ? "Edit template" : "New template"}
      description="Callers pick a template on a case, see it filled in, and send it to the customer on WhatsApp."
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="message-template-form" variant="accent" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Saving…" : template ? "Save changes" : "Add template"}
          </Button>
        </>
      }
    >
      <form id="message-template-form" onSubmit={onSubmit} className="w-full min-w-0 pb-4">
        <FieldGroup>
          <FieldSet>
            <FieldLegend>Message</FieldLegend>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="template-name">Name</FieldLabel>
              <Input id="template-name" value={values.name} onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))} placeholder="EMI reminder" aria-invalid={!!errors.name} />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.body}>
              <FieldLabel htmlFor="template-body">Text</FieldLabel>
              <Textarea
                id="template-body"
                rows={5}
                value={values.body}
                onChange={(e) => setValues((v) => ({ ...v, body: e.target.value }))}
                placeholder="Hi {name}, your EMI of {amount} on loan {agreementNo} is overdue. Please pay today."
                aria-invalid={!!errors.body}
              />
              <FieldDescription>Placeholders filled in per case: {MESSAGE_PLACEHOLDERS.map((p) => `{${p.key}} (${p.label.toLowerCase()})`).join(", ")}.</FieldDescription>
              {errors.body && <FieldError>{errors.body}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.description}>
              <FieldLabel htmlFor="template-description">Description (optional)</FieldLabel>
              <Textarea id="template-description" rows={2} value={values.description} onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))} placeholder="When to use this template" aria-invalid={!!errors.description} />
              {errors.description && <FieldError>{errors.description}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.tags}>
              <FieldLabel htmlFor="template-tags">Tags (optional)</FieldLabel>
              {values.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {values.tags.map((t) => (
                    <Badge key={t} variant="secondary" className="gap-1">
                      {t}
                      <button type="button" aria-label={`Remove tag ${t}`} className="rounded-full hover:text-destructive" onClick={() => setValues((v) => ({ ...v, tags: v.tags.filter((x) => x !== t) }))}>
                        <XIcon className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
              <Input
                id="template-tags"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag();
                  }
                }}
                onBlur={addTag}
                placeholder="Type a tag and press Enter (e.g. PTP, Reminder)"
                aria-invalid={!!errors.tags}
              />
              {errors.tags && <FieldError>{errors.tags}</FieldError>}
            </Field>
          </FieldSet>

          <FieldSet>
            <FieldLegend>Visibility</FieldLegend>
            <Field orientation="horizontal">
              <Switch id="template-active" checked={values.active} onCheckedChange={(active) => setValues((v) => ({ ...v, active }))} />
              <FieldLabel htmlFor="template-active">Active (shown to callers)</FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <Switch id="template-admin-only" checked={values.adminOnly} onCheckedChange={(adminOnly) => setValues((v) => ({ ...v, adminOnly }))} />
              <FieldLabel htmlFor="template-admin-only">Admin only (hidden from callers; usable in Broadcasts)</FieldLabel>
            </Field>
          </FieldSet>
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
