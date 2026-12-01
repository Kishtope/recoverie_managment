"use client";

import { useState, type ReactNode } from "react";
import { format, parse } from "date-fns";
import { CheckIcon, CopyIcon, MapPinIcon, PhoneCallIcon, PhoneIcon, UsersIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { LoanDetail } from "../types";

// Up to two initials from a full name for the customer avatar.
const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

// One contact line on the navy panel: icon, small label, then the value in a larger size so numbers are easy to read aloud.
const ContactRow = ({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) => (
  <div className="flex min-w-0 items-start gap-3">
    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 [&_svg]:size-4">{icon}</span>
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs text-white/60">{label}</dt>
      <dd className="wrap-break-word text-base font-medium">{children || <span className="text-white/50">-</span>}</dd>
    </div>
  </div>
);

// One table row on the loan side: label on the left, value right-aligned. Empty values show "-".
const LoanRow = ({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) => (
  <TableRow>
    <TableCell className="w-1/3 text-muted-foreground">{label}</TableCell>
    <TableCell className={cn("text-right whitespace-normal wrap-break-word", mono ? "font-mono text-xs" : "font-medium")}>
      {children || <span className="font-normal text-muted-foreground">-</span>}
    </TableCell>
  </TableRow>
);

// Copies a value and swaps the icon for a tick for a moment, so the click visibly did something.
const CopyButton = ({ value, label, className }: { value: string; label: string; className?: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className={className}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      onClick={() => {
        navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  );
};

/**
 * @component CaseDetailsCard
 * @description Customer and loan details as one two-tone card. The customer is a navy panel (who to call: name, numbers, address, references); the loan is a light statement with the loan ID as
 * its headline and the remaining facts in a table. Layout follows the card's own width (container query), so it stacks inside a narrow tab and splits when there is room.
 * @param loan The case from the detail route.
 */
export const CaseDetailsCard = ({ loan }: { loan: LoanDetail }) => {
  const { customer, retailer } = loan;
  const place = [customer.area, customer.pin].filter(Boolean).join(" · ");
  const active = loan.status === "ACTIVE";
  const disbursed = loan.disbursedOn ? format(parse(loan.disbursedOn, "yyyy-MM-dd", new Date()), "dd MMM yyyy") : null;

  return (
    <Card className="@container gap-0 overflow-hidden py-0">
      <div className="grid min-w-0 @2xl:grid-cols-[5fr_6fr]">
        {/* Customer: the navy panel. */}
        <section className="flex min-w-0 flex-col gap-6 bg-brand-navy p-6 text-white">
          <div className="flex items-center gap-3.5">
            <Avatar className="size-14">
              <AvatarFallback className="bg-brand-orange font-heading text-xl text-brand-navy">{getInitials(customer.name)}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col">
              <h2 className="truncate text-2xl text-white">{customer.name}</h2>
              <span className="text-sm text-white/60">Customer</span>
            </div>
          </div>

          <dl className="flex flex-col gap-4">
            <ContactRow icon={<PhoneIcon aria-hidden />} label="Mobile">{customer.mobilePrimary}</ContactRow>
            <ContactRow icon={<PhoneCallIcon aria-hidden />} label="Alternate">{customer.mobileAlt}</ContactRow>
            <ContactRow icon={<MapPinIcon aria-hidden />} label="Address">
              {customer.address}
              {place && <span className="block text-sm font-normal text-white/60">{place}</span>}
            </ContactRow>
          </dl>

          {customer.references.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-white/15 pt-5">
              <h3 className="flex items-center gap-1.5 text-sm font-medium text-white/80">
                <UsersIcon className="size-4" aria-hidden />
                References
              </h3>
              <ul className="flex flex-col gap-2">
                {customer.references.map((r, i) => (
                  <li key={i} className="flex min-w-0 items-center justify-between gap-3 rounded-[14px] bg-white/10 px-3.5 py-2.5 text-sm">
                    <span className="truncate font-medium">{r.name || "-"}</span>
                    <span className="shrink-0 text-xs text-white/65">{[r.relation, r.mobile].filter(Boolean).join(" · ") || "-"}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Loan: the statement table. */}
        <section className="flex min-w-0 flex-col gap-5 p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-sm text-muted-foreground">Loan ID</span>
              <div className="flex min-w-0 items-center gap-1">
                <span className="truncate font-mono text-xl font-semibold tracking-tight">{loan.agreementNo}</span>
                <CopyButton value={loan.agreementNo} label="loan ID" />
              </div>
            </div>
            <Badge variant={active ? "secondary" : "outline"}>{active ? "Active" : "Closed"}</Badge>
          </div>

          <Table>
            <TableBody>
            <LoanRow label="Company">{loan.company}</LoanRow>
            <LoanRow label="Branch">{loan.branch}</LoanRow>
            <LoanRow label="Disbursed on">{disbursed}</LoanRow>
            <LoanRow label="Retailer">
              {retailer ? (
                <>
                  {retailer.name} ({retailer.code})
                  <span className="block text-xs font-normal text-muted-foreground">{[retailer.city, retailer.mobile].filter(Boolean).join(" · ")}</span>
                </>
              ) : null}
            </LoanRow>
            <LoanRow label="Case ID" mono>
              <span className="inline-flex max-w-full items-center gap-1">
                <span className="min-w-0 break-all">{loan.id}</span>
                <CopyButton value={loan.id} label="case ID" className="size-6" />
              </span>
            </LoanRow>
            </TableBody>
          </Table>
        </section>
      </div>
    </Card>
  );
};
