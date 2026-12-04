"use client";

import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { format, parse } from "date-fns";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { LmsCustomerResponse, LoanDetail } from "../types";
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

/**
 * @component CaseDetailsCard
 * @description Customer and contact panel (column 1 of the case page, and the "Customer" popover on medium screens). Numbers come with their own call button (only for the agent
 * the case is allocated to). Any field that is empty, null or "-" is hidden; with no phone number at all a single warning line replaces the contact block. The case ID is shown short
 * with the full value in a tooltip and copied on click, so it never wraps.
 * @param loan The case from the detail route.
 * @param showDisbursed Show the imported disbursal date; off when the LMS shows it in the Loan tab.
 * @param lmsCustomer The customer as the LMS holds them (loaded in parallel with the case). Its numbers fill the contact block when our own file has none; its other details show under "From the LMS".
 */
export const CaseDetailsCard = ({ loan, showDisbursed, lmsCustomer, className }: { loan: LoanDetail; showDisbursed: boolean; lmsCustomer?: UseQueryResult<LmsCustomerResponse>; className?: string }) => {
  const { customer, retailer } = loan;
  const place = [customer.landmark, customer.area, customer.state, customer.pin].filter(hasValue).join(" · ");
  const disbursed = hasValue(loan.disbursedOn) ? format(parse(loan.disbursedOn, "yyyy-MM-dd", new Date()), "dd MMM yyyy") : null;
  const references = customer.references.filter((r) => hasValue(r.name) || hasValue(r.mobile));
  // The LMS's own record of this customer, once it has loaded.
  const lms = lmsCustomer?.data?.customer;
  // Details only the LMS has (or that ours lacks); each is hidden when empty.
  const lmsRows = [
    hasValue(lms?.fatherName) && <Row key="father" label="Father's name">{lms?.fatherName}</Row>,
    hasValue(lms?.email) && !hasValue(customer.email) && <Row key="email" label="Email">{lms?.email}</Row>,
    hasValue(lms?.address) && !hasValue(customer.address) && (
      <Row key="address" label="Address">
        {lms?.address}
        {lms?.place && <span className="block text-xs font-normal text-muted-foreground">{lms.place}</span>}
      </Row>
    ),
    hasValue(lms?.maskedPan) && !hasValue(customer.pan) && <Row key="pan" label="PAN"><span className="font-mono">{lms?.maskedPan}</span></Row>,
    hasValue(lms?.customerCode) && <Row key="code" label="LMS customer code"><span className="font-mono">{lms?.customerCode}</span></Row>,
  ].filter(Boolean);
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
      {/* Phone numbers live in the case header now; only the address stays here. */}
      {hasValue(customer.address) && (
        <section className="flex flex-col gap-2">
          <dl>
            <Row label="Address">
              {customer.address}
              {place && <span className="block text-xs font-normal text-muted-foreground">{place}</span>}
            </Row>
          </dl>
        </section>
      )}

      {profileRows.length > 0 && (
        <>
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

      {lmsRows.length > 0 && (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="text-sm">From the LMS</h2>
            <dl className="flex flex-col gap-2">{lmsRows}</dl>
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
