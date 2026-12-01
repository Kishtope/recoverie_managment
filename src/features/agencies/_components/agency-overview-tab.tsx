"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DataTable } from "@/components/data-table";
import { EntityEmptyView } from "@/components/entity-components/entity-empty-view";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { StatCard } from "@/components/stat-card";
import { getErrorMessage } from "@/lib/get-error-message";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useGetAgencyDashboard } from "../hooks/use-get-agencies";
import { AGENCY_PERIODS, AGENCY_PERIOD_LABELS, type AgencyPeriod } from "../types";
import { agencyPerformanceColumns } from "./agency-performance-table";

/**
 * @component AgencyOverviewTab
 * @description Overview tab of the Agencies page: stat cards (agencies, people, active cases, outstanding, collected, agreements ending soon) and the
 * per-agency performance table. Only "collected" follows the period filter; the other numbers are as of now.
 */
export const AgencyOverviewTab = ({ period, onPeriodChange }: { period: AgencyPeriod; onPeriodChange: (period: AgencyPeriod) => void }) => {
  const { data, isPending, isError, error, isPlaceholderData } = useGetAgencyDashboard(period);

  if (isPending) return <LoadingView message="Loading overview…" />;
  if (isError) return <ErrorView message={getErrorMessage(error, "Couldn't load the overview.")} />;

  const { totals } = data;
  return (
    <div className={cn("flex flex-col gap-4", isPlaceholderData && "opacity-60")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Cases and outstanding are as of today. Collected follows the period.</p>
        <ToggleGroup variant="outline" aria-label="Period" value={[period]} onValueChange={(v) => v[0] && onPeriodChange(v[0] as AgencyPeriod)}>
          {AGENCY_PERIODS.map((p) => (
            <ToggleGroupItem key={p} value={p}>{AGENCY_PERIOD_LABELS[p]}</ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <StatCard label="Agencies" value={totals.agencies.toLocaleString("en-IN")} note={`${totals.active} active · ${totals.inactive} inactive`} />
        <StatCard label="Members" value={totals.members.toLocaleString("en-IN")} note="People working under an agency" />
        <StatCard label="Active cases" value={totals.activeCases.toLocaleString("en-IN")} note="Held by agencies now" />
        <StatCard label="Outstanding" value={formatInr(totals.outstanding)} note="Overdue on those cases" />
        <StatCard label="Collected" value={formatInr(totals.collected)} note={AGENCY_PERIOD_LABELS[period]} />
        <StatCard label="Agreements ending" value={totals.agreementsEnding.toLocaleString("en-IN")} note="Expired or ending within 30 days" />
      </div>

      {data.items.length === 0 ? (
        <EntityEmptyView empty_label="No agencies" message="Create an agency to see how it performs." />
      ) : (
        <>
          <h2 className="text-lg">Agency performance</h2>
          <DataTable columns={agencyPerformanceColumns} rows={data.items} getRowKey={(a) => a.agencyId} />
        </>
      )}
    </div>
  );
};
