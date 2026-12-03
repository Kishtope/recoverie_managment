"use client";

import type { ReactNode } from "react";
import { format, parse } from "date-fns";
import { PhoneIcon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { StartCallInput } from "@/features/calls/types";
import { useStartCall } from "@/features/calls/hooks/use-start-call";
import { cn } from "@/lib/utils";
import type { LoanDetail } from "../types";
import { CopyButton } from "./copy-button";

// True when a value carries real information (not empty, null or a bare dash from an import).
const hasValue = (v: string | null | undefined): v is string => !!v && v.trim() !== "" && v.trim() !== "-";

// One label / value pair. Long values wrap at any character so they never push the panel sideways.
const Row = ({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) => (
  <div className="flex min-w-0 items-center justify-between gap-2">
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-[13px] font-medium [overflow-wrap:anywhere]">{children}</dd>
    </div>
    {action}
  </div>
);

// Calls one of the customer's numbers through the dialler; the server looks up the real number from the slot.
const DialButton = ({ loanId, slot, label, canCall }: { loanId: string; slot: StartCallInput["numberSlot"]; label: string; canCall: boolean }) => {
  const { mutate, isPending, variables } = useStartCall();
  const busy = isPending && variables?.numberSlot === slot;
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button size="icon-sm" variant="outline" aria-label={`Call ${label}`} disabled={!canCall || isPending} onClick={() => mutate({ loanId, numberSlot: slot })} />}
      >
        {busy ? <Spinner /> : <PhoneIcon />}
      </TooltipTrigger>
      <TooltipContent>{canCall ? `Call ${label}` : "Calling is not available right now"}</TooltipContent>
    </Tooltip>
  );
};

/**
 * @component CaseDetailsCard
 * @description Customer and contact panel (column 1 of the case page, and the "Customer" popover on medium screens). Numbers come with their own call button (only for the agent
 * the case is allocated to). Any field that is empty, null or "-" is hidden; with no phone number at all a single warning line replaces the contact block. The case ID is shown short
 * with the full value in a tooltip and copied on click, so it never wraps.
 * @param loan The case from the detail route.
 * @param showDisbursed Show the imported disbursal date; off when the LMS shows it in the Loan tab.
 */
export const CaseDetailsCard = ({ loan, showDisbursed, className }: { loan: LoanDetail; showDisbursed: boolean; className?: string }) => {
  const { customer, retailer } = loan;
  const place = [customer.landmark, customer.area, customer.state, customer.pin].filter(hasValue).join(" · ");
  const disbursed = hasValue(loan.disbursedOn) ? format(parse(loan.disbursedOn, "yyyy-MM-dd", new Date()), "dd MMM yyyy") : null;
  const references = customer.references.filter((r) => hasValue(r.name) || hasValue(r.mobile));
  const extraPhones = customer.extraPhones.filter((ph) => hasValue(ph.mobile));
  const hasPhone = hasValue(customer.mobilePrimary) || hasValue(customer.mobileAlt) || extraPhones.length > 0;
  // KYC and home details from the customer file; each is hidden when empty. PAN arrives already masked.
  const profileRows = [
    hasValue(customer.dob) && <Row key="dob" label="Date of birth">{format(parse(customer.dob, "yyyy-MM-dd", new Date()), "dd MMM yyyy")}</Row>,
    hasValue(customer.pan) && <Row key="pan" label="PAN"><span className="font-mono">{customer.pan}</span></Row>,
    hasValue(customer.email) && <Row key="email" label="Email">{customer.email}</Row>,
    hasValue(customer.occupation) && <Row key="occupation" label="Occupation">{customer.occupation}</Row>,
    hasValue(customer.residenceType) && <Row key="residence" label="Residence">{customer.residenceType}{hasValue(customer.landlordName) && <span className="block text-xs font-normal text-muted-foreground">Landlord {customer.landlordName}</span>}</Row>,
    hasValue(customer.workAddress) && <Row key="work" label="Work address">{customer.workAddress}</Row>,
  ].filter(Boolean);
  const loanRows = [
    hasValue(loan.company) && <Row key="company" label="Company">{loan.company}</Row>,
    hasValue(loan.branch) && <Row key="branch" label="Branch">{loan.branch}</Row>,
    showDisbursed && disbursed && <Row key="disbursed" label="Disbursed on">{disbursed}</Row>,
    retailer && (
      <Row key="retailer" label="Retailer">
        {retailer.name} ({retailer.code})
        {[retailer.city, retailer.mobile].some(hasValue) && <span className="block text-xs font-normal text-muted-foreground">{[retailer.city, retailer.mobile].filter(hasValue).join(" · ")}</span>}
      </Row>
    ),
  ].filter(Boolean);

  return (
    <aside aria-label="Customer and contact" className={cn("flex min-w-0 flex-col gap-3", className)}>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm">Contact</h2>
        {hasPhone ? (
          <dl className="flex flex-col gap-2">
            {hasValue(customer.mobilePrimary) && (
              <Row label="Mobile" action={loan.canAddOutcome && <DialButton loanId={loan.id} slot="primary" label="mobile" canCall={loan.canCall} />}>
                <span className="tabular-nums">{customer.mobilePrimary}</span>
              </Row>
            )}
            {hasValue(customer.mobileAlt) && (
              <Row label="Alternate" action={loan.canAddOutcome && <DialButton loanId={loan.id} slot="alt" label="alternate number" canCall={loan.canCall} />}>
                <span className="tabular-nums">{customer.mobileAlt}</span>
              </Row>
            )}
            {extraPhones.map((ph) => (
              <Row key={ph.id} label={hasValue(ph.label) ? ph.label : "Other number"} action={loan.canAddOutcome && <DialButton loanId={loan.id} slot={`extra:${ph.id}`} label={hasValue(ph.label) ? ph.label : "other number"} canCall={loan.canCall} />}>
                <span className="tabular-nums">{ph.mobile}</span>
              </Row>
            ))}
          </dl>
        ) : (
          <p className="flex items-start gap-2 rounded-[14px] bg-brand-peach px-3 py-2 text-[13px] font-medium">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-brand-ember" aria-hidden />
            No phone number on file.
          </p>
        )}
        {hasValue(customer.address) && (
          <dl>
            <Row label="Address">
              {customer.address}
              {place && <span className="block text-xs font-normal text-muted-foreground">{place}</span>}
            </Row>
          </dl>
        )}
      </section>

      {profileRows.length > 0 && (
        <>
          <Separator />
          <section className="flex flex-col gap-2">
            <h2 className="text-sm">Customer</h2>
            <dl className="flex flex-col gap-2">{profileRows}</dl>
          </section>
        </>
      )}

      {references.length > 0 && (
        <>
          <Separator />
          <section className="flex flex-col gap-2">
            <h2 className="text-sm">References</h2>
            <ul className="flex flex-col gap-1.5">
              {references.map((r, i) => (
                <li key={i} className="flex min-w-0 flex-col text-[13px]">
                  <span className="font-medium [overflow-wrap:anywhere]">{hasValue(r.name) ? r.name : "Unnamed"}</span>
                  {[r.relation, r.mobile].some(hasValue) && <span className="text-xs text-muted-foreground tabular-nums">{[r.relation, r.mobile].filter(hasValue).join(" · ")}</span>}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <Separator />
      <section className="flex flex-col gap-2">
        <h2 className="text-sm">Loan</h2>
        {loanRows.length > 0 && <dl className="flex flex-col gap-2">{loanRows}</dl>}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <span className="text-xs text-muted-foreground">Case ID</span>
            <Tooltip>
              <TooltipTrigger render={<span className="w-fit font-mono text-xs" />}>{loan.id.slice(0, 8)}…</TooltipTrigger>
              <TooltipContent>{loan.id}</TooltipContent>
            </Tooltip>
          </div>
          <CopyButton value={loan.id} label="case ID" />
        </div>
      </section>
    </aside>
  );
};
