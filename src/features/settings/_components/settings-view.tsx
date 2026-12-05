"use client";

import { useState } from "react";
import { BadgePercentIcon, LayoutDashboardIcon, PhoneCallIcon, RotateCcwIcon, SaveIcon, WaypointsIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { EntityContainer } from "@/components/entity-components/entity-container";
import { EntityHeader } from "@/components/entity-components/entity-header";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { MessageTemplatesSection } from "@/features/message-templates/_components/message-templates-section";
import { RateCorrectionSection } from "@/features/rate-corrections/_components/rate-correction-section";
import { getErrorMessage } from "@/lib/get-error-message";
import type { SettingValues } from "@/lib/settings-defaults";
import { useGetSettings, useUpdateSettings } from "../hooks/use-settings";
import { updateSettingsSchema } from "../schemas";

// Raw form text; converted to numbers only when validating on submit.
type Values = { tries: string; grace: string; target: string; settlementLimit: string; settlementValidity: string; dpd0: string; dpd31: string; dpd61: string; dpd91: string; callerIds: string; strategy: "random" | "round_robin" };

// The form field of each DPD bucket's Manager limit.
const BUCKET_FIELDS = { "0-30": "dpd0", "31-60": "dpd31", "61-90": "dpd61", "90+": "dpd91" } as const;

// Form text of one bucket's limit; empty means "use the general limit".
const bucketText = (s: SettingValues, bucket: keyof typeof BUCKET_FIELDS) => {
  const limit = s["settlement.dpdLimits"]?.[bucket];
  return typeof limit === "number" ? String(limit) : "";
};

// Form text for the current settings.
const toValues = (s: SettingValues): Values => ({
  tries: String(s["followUp.notReachableTries"]),
  grace: String(s["ptp.graceDays"]),
  settlementLimit: String(s["settlement.managerLimitPct"]),
  settlementValidity: String(s["settlement.validityDays"]),
  dpd0: bucketText(s, "0-30"),
  dpd31: bucketText(s, "31-60"),
  dpd61: bucketText(s, "61-90"),
  dpd91: bucketText(s, "90+"),
  target: s["dashboard.monthlyTargetPct"] === null ? "" : String(s["dashboard.monthlyTargetPct"]),
  // One caller ID per line in the textarea.
  callerIds: (s["telephony.callerIds"] ?? []).join("\n"),
  strategy: s["telephony.callerIdStrategy"] ?? "random",
});

// Textarea text -> list of numbers: split on lines, trim, drop empty lines.
const parseCallerIds = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

// Empty text is "not filled"; anything else is the number (NaN is left to zod to reject).
const num = (text: string) => (text.trim() === "" ? undefined : Number(text));

// One numeric field with a unit suffix inside the box, plus its hint and error.
const NumberField = ({
  id, label, hint, unit, value, error, onChange,
}: { id: string; label: string; hint?: string; unit: string; value: string; error?: string; onChange: (v: string) => void }) => (
  <Field data-invalid={!!error}>
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <InputGroup className="max-w-52">
      <InputGroupInput id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} />
      <InputGroupAddon align="inline-end">
        <InputGroupText>{unit}</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
    {hint && <FieldDescription>{hint}</FieldDescription>}
    {error && <FieldError>{error}</FieldError>}
  </Field>
);

// A settings section: icon, title and explanation on the left, the fields on the right (stacked on small screens).
const Section = ({
  icon: Icon, title, description, aside, children,
}: { icon: React.ElementType; title: string; description: string; aside?: React.ReactNode; children: React.ReactNode }) => (
  <Card>
    <CardContent className="grid gap-6 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:gap-10">
      <div className="flex flex-col gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Icon className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <CardTitle className="text-lg">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {aside}
      </div>
      <FieldGroup>{children}</FieldGroup>
    </CardContent>
  </Card>
);

// The editable form; mounted once the settings have loaded so its fields start from the saved values.
const SettingsForm = ({ initial }: { initial: SettingValues }) => {
  const { mutate, isPending } = useUpdateSettings();
  const [values, setValues] = useState<Values>(() => toValues(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Unsaved changes: the form text differs from what is saved.
  const saved = toValues(initial);
  const dirty = (Object.keys(saved) as (keyof Values)[]).some((k) => values[k] !== saved[k]);
  const set = (field: keyof Values) => (value: string) => setValues((v) => ({ ...v, [field]: value }));

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = updateSettingsSchema.safeParse({
      "followUp.notReachableTries": num(values.tries),
      "ptp.graceDays": num(values.grace),
      "settlement.managerLimitPct": num(values.settlementLimit),
      "settlement.validityDays": num(values.settlementValidity),
      // An empty bucket is null (use the general limit), not undefined.
      "settlement.dpdLimits": Object.fromEntries((Object.keys(BUCKET_FIELDS) as (keyof typeof BUCKET_FIELDS)[]).map((b) => [b, num(values[BUCKET_FIELDS[b]]) ?? null])),
      "dashboard.monthlyTargetPct": num(values.target) ?? null,
      "telephony.callerIds": parseCallerIds(values.callerIds),
      "telephony.callerIdStrategy": values.strategy,
    });
    if (!parsed.success) {
      // Maps each zod issue to the form field it belongs to.
      const fieldOf = (path: PropertyKey[]) =>
        path[0] === "settlement.dpdLimits" ? (BUCKET_FIELDS[path[1] as keyof typeof BUCKET_FIELDS] ?? "target")
          : path[0] === "followUp.notReachableTries" ? "tries"
          : path[0] === "ptp.graceDays" ? "grace"
          : path[0] === "settlement.managerLimitPct" ? "settlementLimit"
          : path[0] === "settlement.validityDays" ? "settlementValidity"
          : path[0] === "telephony.callerIds" ? "callerIds"
          : path[0] === "telephony.callerIdStrategy" ? "strategy"
            : "target";
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [fieldOf(i.path), i.message])));
      return;
    }
    setErrors({});
    mutate(parsed.data);
  };

  return (
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-4">
      <Section icon={WaypointsIcon} title="Follow-up rules" description="When a case needs another touch, and when a promise to pay counts as broken.">
        <NumberField id="tries" label="Not-reachable tries" unit="in a row" value={values.tries} error={errors.tries} onChange={set("tries")} hint="This many not-reachable outcomes in a row flag the case for a field visit." />
        <Separator />
        <NumberField id="grace" label="PTP grace days" unit="days" value={values.grace} error={errors.grace} onChange={set("grace")} hint="A promise to pay counts as broken only after the promised day plus these days." />
      </Section>

      <Section icon={BadgePercentIcon} title="Settlements" description="How much of an overdue amount a Manager may waive without an Admin, and how long an approved offer stays open.">
        <NumberField id="settlementLimit" label="Manager approval limit" unit="% waived" value={values.settlementLimit} error={errors.settlementLimit} onChange={set("settlementLimit")} hint="A Manager can approve a settlement that waives up to this share of the overdue amount. Anything above needs an Admin." />
        <Separator />
        <NumberField id="settlementValidity" label="Offer validity" unit="days" value={values.settlementValidity} error={errors.settlementValidity} onChange={set("settlementValidity")} hint="The pre-filled deadline when approving a settlement: today plus this many days. The approver can change it. If the customer has not paid by then, the offer expires." />
        <Separator />
        <p className="text-sm text-muted-foreground">Manager limit by DPD. Old dues often get a bigger waiver. Leave a box empty to use the general limit above.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField id="dpd0" label="DPD 0–30" unit="% waived" value={values.dpd0} error={errors.dpd0} onChange={set("dpd0")} />
          <NumberField id="dpd31" label="DPD 31–60" unit="% waived" value={values.dpd31} error={errors.dpd31} onChange={set("dpd31")} />
          <NumberField id="dpd61" label="DPD 61–90" unit="% waived" value={values.dpd61} error={errors.dpd61} onChange={set("dpd61")} />
          <NumberField id="dpd91" label="DPD 90+" unit="% waived" value={values.dpd91} error={errors.dpd91} onChange={set("dpd91")} />
        </div>
      </Section>

      <Section icon={PhoneCallIcon} title="Calling" description="The caller ID customers see when an agent calls them. The agent's own number is never shown.">
        <Field data-invalid={!!errors.callerIds}>
          <FieldLabel htmlFor="callerIds">Caller IDs</FieldLabel>
          <Textarea
            id="callerIds"
            rows={5}
            className="max-w-sm font-mono"
            placeholder={"One number per line, e.g.\n9112345678"}
            value={values.callerIds}
            onChange={(e) => set("callerIds")(e.target.value)}
            aria-invalid={!!errors.callerIds}
          />
          <FieldDescription>10 to 13 digits each, no spaces. Leave empty to use the DeepCall account default.</FieldDescription>
          {errors.callerIds && <FieldError>{errors.callerIds}</FieldError>}
        </Field>
        <Separator />
        <Field data-invalid={!!errors.strategy}>
          <FieldLabel>Rotation</FieldLabel>
          <ToggleGroup variant="outline" aria-label="Rotation" value={[values.strategy]} onValueChange={(v) => v[0] && setValues((cur) => ({ ...cur, strategy: v[0] as Values["strategy"] }))}>
            <ToggleGroupItem value="random">Random</ToggleGroupItem>
            <ToggleGroupItem value="round_robin">Round-robin</ToggleGroupItem>
          </ToggleGroup>
          <FieldDescription>Random picks any number each call. Round-robin uses them in order, one after another.</FieldDescription>
          {errors.strategy && <FieldError>{errors.strategy}</FieldError>}
        </Field>
      </Section>

      <Section icon={LayoutDashboardIcon} title="Dashboard" description="What the collection chart is measured against.">
        <NumberField id="target" label="Monthly collection target" unit="%" value={values.target} error={errors.target} onChange={set("target")} hint="Optional. Leave empty for no target line on the collection chart." />
      </Section>

      {/* Save bar: stays in view at the bottom of the page and shows whether anything is unsaved. */}
      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-full border bg-card px-4 py-2 shadow-float">
        <p className="pl-2 text-sm text-muted-foreground">{dirty ? "You have unsaved changes." : "All changes saved."}</p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={!dirty || isPending}
            onClick={() => {
              setValues(saved);
              setErrors({});
            }}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Reset
          </Button>
          <Button type="submit" disabled={!dirty || isPending}>
            {isPending ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
            {isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </form>
  );
};

/**
 * @component SettingsView
 * @description Admin Settings page: not-reachable tries, PTP grace days, settlement limits and the monthly target. Values are validated with the
 * same zod schema the API uses; the hook shows the toast.
 */
export const SettingsView = () => {
  const { data, isPending, isError, error } = useGetSettings();
  return (
    <EntityContainer header={<EntityHeader title="Settings" description="Rules the whole team works by. Only Admins can change them." />}>
      {isPending ? (
        <LoadingView message="Loading settings…" />
      ) : isError ? (
        <ErrorView message={getErrorMessage(error, "Couldn't load settings.")} />
      ) : (
        <div className="flex w-full flex-col gap-4">
          <SettingsForm initial={data} />
          <RateCorrectionSection />
          <MessageTemplatesSection />
        </div>
      )}
    </EntityContainer>
  );
};
