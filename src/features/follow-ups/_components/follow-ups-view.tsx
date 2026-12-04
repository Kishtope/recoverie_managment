"use client";

import { useMemo } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DataTable } from "@/components/data-table";
import { EntityContainer } from "@/components/entity-components/entity-container";
import { EntityEmptyView } from "@/components/entity-components/entity-empty-view";
import { EntityHeader } from "@/components/entity-components/entity-header";
import { EntityPagination } from "@/components/entity-components/entity-pagination";
import { EntitySearch } from "@/components/entity-components/entity-search";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { useGetLoans } from "@/features/cases/hooks/use-get-loans";
import { partPaymentColumns } from "@/features/part-payments/_components/part-payments-table";
import { useGetPartPayments } from "@/features/part-payments/hooks/use-get-part-payments";
import { PART_PAYMENT_FILTERS, PART_PAYMENT_FILTER_LABELS, type PartPaymentFilter } from "@/features/part-payments/types";
import { FilterSelect } from "@/components/filter-select";
import { DPD_FILTER_CHOICES, DPD_FILTER_LABELS } from "@/lib/dpd-bucket";
import { getErrorMessage } from "@/lib/get-error-message";
import { cn } from "@/lib/utils";
import { useFollowUpsParams } from "../hooks/use-follow-ups-params";
import { FOLLOW_UP_PARTY_INFO, FOLLOW_UP_TAB_INFO, type FollowUpParty, type FollowUpTabValue } from "../types";
import { FollowUpTabs, PartyTabs } from "./follow-up-tabs";
import { getFollowUpColumns } from "./follow-ups-table";
import { MissedCallsSheet } from "./missed-calls-sheet";

const PAGE_SIZE = 10;

// DPD dropdown choices: any, the exact buckets and the cumulative "under N" ranges.
const DPD_OPTIONS = [{ value: "all", label: "Any DPD" }, ...DPD_FILTER_CHOICES.map((f) => ({ value: f, label: `DPD ${DPD_FILTER_LABELS[f]}` }))];

/**
 * @component FollowUpsView
 * @description The agent's calling worklist in seven tabs: New (never called), Today (due and not called yet), Post (already called), Closed, Part payment
 * (customers who agreed to pay in parts), and Customer voice / Retailer voice (cases with a voice note from that source, newest first). All but Part payment read the same loans API as My cases with a `tab` filter, so the numbers always agree; Part payment reads the plans
 * API and overlaps the others on purpose (a customer can be due today and on a plan), which the hint under the tabs says. Tab, chip, search and page live in the URL.
 */
export const FollowUpsView = () => {
  const params = useFollowUpsParams();
  const party = params.filters.party as FollowUpParty;
  const tab = params.filters.tab as FollowUpTabValue;
  const isPlans = tab === "part-payment";
  const plansFilter = params.filters.plans as PartPaymentFilter;
  const loans = useGetLoans({
    q: params.q,
    agentId: "",
    company: "",
    branch: "",
    followUp: "",
    outcome: "",
    flag: "",
    dpd: params.filters.dpd,
    tab,
    party,
    page: params.page,
    pageSize: PAGE_SIZE,
  }, !isPlans);
  const plans = useGetPartPayments({ q: params.q, filter: plansFilter, party, page: params.page, pageSize: PAGE_SIZE }, isPlans);
  // Whichever list the active tab shows; both have the same paging shape.
  const { isPending, isError, error, isPlaceholderData } = isPlans ? plans : loans;
  const total = (isPlans ? plans.data?.total : loans.data?.total) ?? null;
  const pageSize = (isPlans ? plans.data?.pageSize : loans.data?.pageSize) ?? PAGE_SIZE;
  const pageNo = (isPlans ? plans.data?.page : loans.data?.page) ?? 1;
  // The Retailer column shows on the Retailers list once the rows carry retailer data (Admins only).
  const showRetailer = party === "retailer" && !!loans.data?.items.some((l) => l.retailer);
  const columns = useMemo(() => getFollowUpColumns(tab, showRetailer), [tab, showRetailer]);
  const totalPages = total !== null ? Math.ceil(total / pageSize) : 0;

  const toolbar = (
    <div className="flex flex-col gap-2">
      {/* One row: worklist tabs on the left, filters and search pushed to the right; wraps below on narrow screens. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <FollowUpTabs value={tab} onChange={(t) => params.setFilter("tab", t)} />
        <div className="flex flex-wrap items-center gap-2">
        <EntitySearch value={params.searchInput} onChange={params.setSearchInput} placeholder="Search name, agreement, mobile" />
        {!isPlans && <FilterSelect value={params.filters.dpd} onChange={(v) => params.setFilter("dpd", v)} options={DPD_OPTIONS} ariaLabel="DPD" />}
        {isPlans && (
          <ToggleGroup variant="outline" value={[plansFilter]} onValueChange={(v) => v[0] && params.setFilter("plans", v[0])} aria-label="Show plans">
            {PART_PAYMENT_FILTERS.map((f) => (
              <ToggleGroupItem key={f} value={f}>
                {PART_PAYMENT_FILTER_LABELS[f]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {FOLLOW_UP_TAB_INFO[tab].hint}
        {total !== null ? ` · ${total} ${total === 1 ? (isPlans ? "plan" : FOLLOW_UP_PARTY_INFO[party].noun) : isPlans ? "plans" : FOLLOW_UP_PARTY_INFO[party].plural}` : ""}
      </p>
    </div>
  );

  return (
    <EntityContainer
      header={
        <div className="flex min-w-0 flex-col gap-4">
          <EntityHeader title="Follow-ups" description="Who to call next." />
          {/* Customers / Retailers picks the list; the worklist tabs below filter within it. */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PartyTabs value={party} onChange={(p) => params.setFilter("party", p)} />
            {/* Callback queue: opens in a side sheet instead of taking space above the table. */}
            <MissedCallsSheet />
          </div>
        </div>
      }
      search={toolbar}
      pagination={<EntityPagination page={params.page} totalPages={totalPages} onPageChange={params.setPage} disabled={isPlaceholderData} />}
    >
      <div className="flex min-w-0 flex-col gap-4">
        {isPending ? (
          <LoadingView message="Loading follow-ups…" />
        ) : isError ? (
          <ErrorView message={getErrorMessage(error, "Couldn't load follow-ups.")} />
        ) : isPlans ? (
          plans.data && plans.data.items.length > 0 ? (
            <DataTable className={cn(isPlaceholderData && "opacity-60")} columns={partPaymentColumns} rows={plans.data.items} startIndex={(pageNo - 1) * pageSize} getRowKey={(p) => p.id} />
          ) : (
            <EntityEmptyView empty_label="No part-payment plans" message={params.q ? "No plans match this search." : "No plans here. Start one from a case when a customer agrees to pay in parts."} />
          )
        ) : loans.data && loans.data.items.length > 0 ? (
          <DataTable className={cn(isPlaceholderData && "opacity-60")} columns={columns} rows={loans.data.items} startIndex={(pageNo - 1) * pageSize} getRowKey={(l) => l.id} />
        ) : (
          <EntityEmptyView empty_label="Nothing here" message={params.q ? "No customers match this search." : "No customers in this tab."} />
        )}
      </div>
    </EntityContainer>
  );
};
