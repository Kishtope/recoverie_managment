"use client";

import { useMemo, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable } from "@/components/data-table";
import { EntityContainer } from "@/components/entity-components/entity-container";
import { EntityEmptyView } from "@/components/entity-components/entity-empty-view";
import { EntityHeader } from "@/components/entity-components/entity-header";
import { EntityPagination } from "@/components/entity-components/entity-pagination";
import { EntitySearch } from "@/components/entity-components/entity-search";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { getErrorMessage } from "@/lib/get-error-message";
import { cn } from "@/lib/utils";
import { useGetAgencies } from "../hooks/use-get-agencies";
import { useUpdateAgency } from "../hooks/use-agency-mutations";
import { useAgenciesParams } from "../hooks/use-agencies-params";
import { AGENCY_FILTERS, AGENCY_TABS, AGENCY_TAB_LABELS, type AgencyFilter, type AgencyItem, type AgencyPeriod, type AgencyTab } from "../types";
import { AgencyFormDialog } from "./agency-form-dialog";
import { AgencyOverviewTab } from "./agency-overview-tab";
import { getAgenciesColumns } from "./agencies-table";

const PAGE_SIZE = 10;

const FILTER_LABELS: Record<AgencyFilter, string> = { all: "All", active: "Active", inactive: "Inactive" };

/**
 * @component AgenciesView
 * @description Agencies page (Admin): an Overview tab with totals and per-agency performance, and an Agencies tab to create, edit, activate and deactivate
 * agencies. Agencies are never deleted; an inactive agency gets no new allocations. Tab, status, period, search and page live in the URL.
 */
export const AgenciesView = () => {
  const params = useAgenciesParams();
  const tab = params.filters.tab as AgencyTab;
  const status = params.filters.status as AgencyFilter;
  const period = params.filters.period as AgencyPeriod;

  const { data, isPending, isError, error, isPlaceholderData } = useGetAgencies({ status, q: params.q, page: params.page, pageSize: PAGE_SIZE }, tab === "agencies");
  const update = useUpdateAgency();

  // Which dialog is open: the create / edit form (`editing` null = create) or the deactivate confirmation.
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AgencyItem | null>(null);
  const [deactivating, setDeactivating] = useState<AgencyItem | null>(null);

  const columns = useMemo(
    () =>
      getAgenciesColumns({
        onEdit: (a) => {
          setEditing(a);
          setFormOpen(true);
        },
        onActivate: (a) => update.mutate({ id: a.id, agencyName: a.name, status: "ACTIVE" }),
        onDeactivate: setDeactivating,
        pendingId: update.isPending ? (update.variables?.id ?? null) : null,
      }),
    [update],
  );

  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;
  const from = data && data.total ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.page * data.pageSize, data.total) : 0;

  const tabs = (
    <Tabs value={tab} onValueChange={(v) => params.setFilter("tab", String(v))}>
      <TabsList>
        {AGENCY_TABS.map((t) => (
          <TabsTrigger key={t} value={t}>{AGENCY_TAB_LABELS[t]}</TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );

  const listToolbar = (
    <div className="flex flex-col gap-3">
      {tabs}
      <div className="flex flex-wrap items-center gap-2">
        {/* Status tabs only drive the filter; the table below is shared, so there are no panels. */}
        <Tabs value={status} onValueChange={(v) => params.setFilter("status", String(v))}>
          <TabsList aria-label="Status">
            {AGENCY_FILTERS.map((f) => (
              <TabsTrigger key={f} value={f}>
                {FILTER_LABELS[f]}
                {data && <span className="text-xs text-muted-foreground tabular-nums">{data.counts[f]}</span>}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {params.hasActiveFilters && <Button variant="ghost" size="sm" onClick={params.clearFilters}>Clear filters</Button>}
        <EntitySearch value={params.searchInput} onChange={params.setSearchInput} placeholder="Search name, contact, city or mobile" />
      </div>
      {data && <p className="text-sm text-muted-foreground">{data.total ? `Showing ${from}–${to} of ${data.total} agencies` : "No agencies"}</p>}
    </div>
  );

  return (
    <EntityContainer
      header={
        <EntityHeader
          title="Agencies"
          description="Collection agencies that work cases for you: who runs each one, its terms, and which companies and branches it covers."
          newButtonLabel="New agency"
          onNew={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        />
      }
      search={tab === "agencies" ? listToolbar : tabs}
      pagination={tab === "agencies" ? <EntityPagination page={params.page} totalPages={totalPages} onPageChange={params.setPage} disabled={isPlaceholderData} /> : undefined}
    >
      {tab === "overview" ? (
        <AgencyOverviewTab period={period} onPeriodChange={(p) => params.setFilter("period", p)} />
      ) : isPending ? (
        <LoadingView message="Loading agencies…" />
      ) : isError ? (
        <ErrorView message={getErrorMessage(error, "Couldn't load agencies.")} />
      ) : data.items.length === 0 ? (
        <EntityEmptyView
          empty_label="No agencies"
          message={params.hasActiveFilters ? "No agencies match this search." : "No agencies yet. Create the first one to start giving it cases."}
          onNew={
            params.hasActiveFilters
              ? undefined
              : () => {
                  setEditing(null);
                  setFormOpen(true);
                }
          }
        />
      ) : (
        <DataTable className={cn(isPlaceholderData && "opacity-60")} columns={columns} rows={data.items} startIndex={(data.page - 1) * data.pageSize} getRowKey={(a) => a.id} />
      )}

      <AgencyFormDialog open={formOpen} onOpenChange={setFormOpen} agency={editing} />

      <AlertDialog open={!!deactivating} onOpenChange={(open) => !open && setDeactivating(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate {deactivating?.name}?</AlertDialogTitle>
            <AlertDialogDescription>It stops getting new cases. The cases and people it already has stay with it, and you can activate it again at any time.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deactivating) update.mutate({ id: deactivating.id, agencyName: deactivating.name, status: "INACTIVE" });
                setDeactivating(null);
              }}
            >
              Deactivate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </EntityContainer>
  );
};
