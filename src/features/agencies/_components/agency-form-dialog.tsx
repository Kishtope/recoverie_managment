"use client";

import { useState } from "react";
import { MailIcon, PhoneIcon } from "lucide-react";
import { DatePicker } from "@/components/date-picker";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { MultiCombobox } from "@/components/multi-combobox";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { BRANCHES, COMPANIES } from "@/lib/constants";
import { useAgencyOwnerOptions } from "../hooks/use-get-agencies";
import { useCreateAgency, useUpdateAgency } from "../hooks/use-agency-mutations";
import { createAgencySchema, updateAgencySchema } from "../schemas";
import type { AgencyItem } from "../types";

// One coverage grant as a set key.
const accessKey = (a: { company: string; branch: string }) => `${a.company}|${a.branch}`;

// Form text for the agency being edited (blank for a new one); numbers stay plain strings until submit.
const toValues = (a: AgencyItem | null) => ({
  name: a?.name ?? "",
  ownerUserId: a?.owner?.id ?? "",
  contactPerson: a?.contactPerson ?? "",
  mobile: a?.mobile ?? "",
  email: a?.email ?? "",
  address: a?.address ?? "",
  city: a?.city ?? "",
  state: a?.state ?? "",
  commissionPct: a?.commissionPct?.toString() ?? "",
  agreementStart: a?.agreementStart ?? "",
  agreementEnd: a?.agreementEnd ?? "",
  maxActiveCases: a?.maxActiveCases?.toString() ?? "",
});

/**
 * @component AgencyFormDialog
 * @description Admin form that creates an agency, or edits one when `agency` is given. Sections: details and owner, contact, location, commercial terms
 * (commission, agreement dates, case cap) and which companies and branches the agency may receive cases from. Validated with the same zod schemas the API
 * uses; the hooks show the toast and refresh the lists.
 * @param agency The agency being edited, or null to create a new one.
 */
export const AgencyFormDialog = ({ open, onOpenChange, agency }: { open: boolean; onOpenChange: (open: boolean) => void; agency: AgencyItem | null }) => {
  const create = useCreateAgency();
  const update = useUpdateAgency();
  const isPending = create.isPending || update.isPending;
  const owners = useAgencyOwnerOptions(open, agency?.id);

  const [values, setValues] = useState(() => toValues(agency));
  const [access, setAccess] = useState<Set<string>>(() => new Set(agency?.access.map(accessKey)));
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Sets one field's text.
  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((v) => ({ ...v, [key]: e.target.value }));

  // Replaces one company's ticked branches, leaving the other companies' grants untouched.
  const setCompanyBranches = (company: string, branches: readonly string[]) =>
    setAccess((prev) => {
      const next = new Set([...prev].filter((k) => !k.startsWith(`${company}|`)));
      branches.forEach((branch) => next.add(accessKey({ company, branch })));
      return next;
    });

  // Fills the form from the agency being edited (or blank for a new one) each time the dialog opens, so nothing stale carries over.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValues(toValues(agency));
      setAccess(new Set(agency?.access.map(accessKey)));
      setErrors({});
    }
  }

  const onSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = (v: string) => v.trim();
    const optionalNumber = (v: string) => (text(v) === "" ? null : Number(text(v)));
    const input = {
      name: values.name,
      ownerUserId: values.ownerUserId || null,
      contactPerson: values.contactPerson,
      mobile: values.mobile,
      email: values.email,
      address: values.address,
      city: values.city,
      state: values.state,
      commissionPct: optionalNumber(values.commissionPct),
      agreementStart: values.agreementStart || null,
      agreementEnd: values.agreementEnd || null,
      maxActiveCases: optionalNumber(values.maxActiveCases),
      access: [...access].map((k) => {
        const [company, branch] = k.split("|");
        return { company, branch };
      }),
    };
    const parsed = (agency ? updateAgencySchema : createAgencySchema).safeParse(input);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? "form"), i.message])));
      return;
    }
    setErrors({});
    const done = { onSuccess: () => onOpenChange(false) };
    if (agency) update.mutate({ id: agency.id, agencyName: values.name, ...input } as Parameters<typeof update.mutate>[0], done);
    else create.mutate(input as Parameters<typeof create.mutate>[0], done);
  };

  const ownerOptions = [{ value: "", label: "No owner yet" }, ...(owners.data?.owners ?? []).map((o) => ({ value: o.id, label: o.name }))];

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={agency ? "Edit agency" : "New agency"}
      description={agency ? `Change the details of ${agency.name}.` : "Add a collection agency. Only the name is required; the rest can be filled in later."}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="agency-form" variant="accent" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            {isPending ? "Saving…" : agency ? "Save changes" : "Create agency"}
          </Button>
        </>
      }
    >
      <form id="agency-form" onSubmit={onSubmit} className="w-full min-w-0 pb-4">
        <FieldGroup>
          <FieldSet>
            <FieldLegend>Agency</FieldLegend>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="agency-name">Agency name</FieldLabel>
              <Input id="agency-name" value={values.name} onChange={set("name")} placeholder="Ajay Agency" aria-invalid={!!errors.name} />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.ownerUserId}>
              <FieldLabel htmlFor="agency-owner">Owner</FieldLabel>
              <FormSelect
                id="agency-owner"
                value={values.ownerUserId}
                onChange={(v) => setValues((s) => ({ ...s, ownerUserId: v }))}
                options={ownerOptions}
                disabled={owners.isPending}
                invalid={!!errors.ownerUserId}
              />
              <FieldDescription>Agency owners who don't run an agency yet. Create the user in Team first.</FieldDescription>
              {errors.ownerUserId && <FieldError>{errors.ownerUserId}</FieldError>}
            </Field>
          </FieldSet>

          <FieldSet>
            <FieldLegend>Contact</FieldLegend>
            <Field data-invalid={!!errors.contactPerson}>
              <FieldLabel htmlFor="agency-contact">Contact person</FieldLabel>
              <Input id="agency-contact" value={values.contactPerson} onChange={set("contactPerson")} aria-invalid={!!errors.contactPerson} />
              {errors.contactPerson && <FieldError>{errors.contactPerson}</FieldError>}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.mobile} className="min-w-0">
                <FieldLabel htmlFor="agency-mobile">Mobile number</FieldLabel>
                <InputGroup>
                  <InputGroupAddon>
                    <PhoneIcon />
                  </InputGroupAddon>
                  <InputGroupInput id="agency-mobile" inputMode="numeric" value={values.mobile} onChange={set("mobile")} placeholder="10 digits" aria-invalid={!!errors.mobile} />
                </InputGroup>
                {errors.mobile && <FieldError>{errors.mobile}</FieldError>}
              </Field>
              <Field data-invalid={!!errors.email} className="min-w-0">
                <FieldLabel htmlFor="agency-email">Email</FieldLabel>
                <InputGroup>
                  <InputGroupAddon>
                    <MailIcon />
                  </InputGroupAddon>
                  <InputGroupInput id="agency-email" type="email" value={values.email} onChange={set("email")} aria-invalid={!!errors.email} />
                </InputGroup>
                {errors.email && <FieldError>{errors.email}</FieldError>}
              </Field>
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>Location</FieldLegend>
            <Field data-invalid={!!errors.address}>
              <FieldLabel htmlFor="agency-address">Address</FieldLabel>
              <Textarea id="agency-address" value={values.address} onChange={set("address")} rows={3} aria-invalid={!!errors.address} />
              {errors.address && <FieldError>{errors.address}</FieldError>}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.city} className="min-w-0">
                <FieldLabel htmlFor="agency-city">City</FieldLabel>
                <Input id="agency-city" value={values.city} onChange={set("city")} aria-invalid={!!errors.city} />
                {errors.city && <FieldError>{errors.city}</FieldError>}
              </Field>
              <Field data-invalid={!!errors.state} className="min-w-0">
                <FieldLabel htmlFor="agency-state">State</FieldLabel>
                <Input id="agency-state" value={values.state} onChange={set("state")} aria-invalid={!!errors.state} />
                {errors.state && <FieldError>{errors.state}</FieldError>}
              </Field>
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>Terms</FieldLegend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.commissionPct} className="min-w-0">
                <FieldLabel htmlFor="agency-commission">Commission (%)</FieldLabel>
                <Input id="agency-commission" inputMode="decimal" value={values.commissionPct} onChange={set("commissionPct")} placeholder="e.g. 5" aria-invalid={!!errors.commissionPct} />
                {errors.commissionPct && <FieldError>{errors.commissionPct}</FieldError>}
              </Field>
              <Field data-invalid={!!errors.maxActiveCases} className="min-w-0">
                <FieldLabel htmlFor="agency-cap">Max active cases</FieldLabel>
                <Input id="agency-cap" inputMode="numeric" value={values.maxActiveCases} onChange={set("maxActiveCases")} placeholder="No limit" aria-invalid={!!errors.maxActiveCases} />
                {errors.maxActiveCases && <FieldError>{errors.maxActiveCases}</FieldError>}
              </Field>
              <Field className="min-w-0">
                <FieldLabel>Agreement starts</FieldLabel>
                <DatePicker clearable value={values.agreementStart} onChange={(v) => setValues((s) => ({ ...s, agreementStart: v }))} max={values.agreementEnd || undefined} />
              </Field>
              <Field data-invalid={!!errors.agreementEnd} className="min-w-0">
                <FieldLabel>Agreement ends</FieldLabel>
                <DatePicker clearable value={values.agreementEnd} onChange={(v) => setValues((s) => ({ ...s, agreementEnd: v }))} min={values.agreementStart || undefined} />
                {errors.agreementEnd && <FieldError>{errors.agreementEnd}</FieldError>}
              </Field>
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>Company and branch coverage</FieldLegend>
            <FieldDescription>Pick the branches this agency can be given cases from. Leave a company empty to give it none.</FieldDescription>
            <FieldGroup className="gap-4">
              {COMPANIES.map((company) => {
                const picked = BRANCHES.filter((branch) => access.has(accessKey({ company, branch })));
                return (
                  <Field key={company}>
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor={`agency-access-${company}`}>{company}</FieldLabel>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setCompanyBranches(company, picked.length === BRANCHES.length ? [] : [...BRANCHES])}>
                        {picked.length === BRANCHES.length ? "Clear" : "Select all"}
                      </Button>
                    </div>
                    <MultiCombobox
                      id={`agency-access-${company}`}
                      value={picked}
                      onChange={(branches) => setCompanyBranches(company, branches)}
                      options={BRANCHES.map((branch) => ({ value: branch, label: branch }))}
                      placeholder="Search branches"
                      emptyLabel="No branch matches"
                    />
                  </Field>
                );
              })}
            </FieldGroup>
            {errors.access && <FieldError>{errors.access}</FieldError>}
          </FieldSet>
        </FieldGroup>
      </form>
    </FormDialog>
  );
};
