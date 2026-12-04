"use client";

import { useMemo, useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { AssignFieldAgentDialog } from "@/components/assign-field-agent-dialog";
import { DataTable } from "@/components/data-table";
import { EntityContainer } from "@/components/entity-components/entity-container";
import { EntityEmptyView } from "@/components/entity-components/entity-empty-view";
import { EntityHeader } from "@/components/entity-components/entity-header";
import { EntityPagination } from "@/components/entity-components/entity-pagination";
import { EntitySearch } from "@/components/entity-components/entity-search";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { useMe } from "@/features/auth/hooks/use-me";
import { todayIst } from "@/lib/dates";
import { getErrorMessage } from "@/lib/get-error-message";
import { cn } from "@/lib/utils";
import { useGetFieldAgents, useGetFieldVisits } from "../hooks/use-get-field-visits";
import { useAssignFieldVisit, useCancelFieldVisit, useCheckInFieldVisit } from "../hooks/use-field-visit-mutations";
import { useFieldVisitsParams } from "../hooks/use-field-visits-params";
import { getPosition } from "../get-position";
import { FIELD_VISIT_FILTER_LABELS, type FieldVisitFilter, type FieldVisitItem } from "../types";
import { FieldVisitOutcomeDialog } from "./field-visit-outcome-dialog";
import { getFieldVisitsColumns } from "./field-visits-table";

const PAGE_SIZE = 10;

// The filters each role sees, in order; a field agent's own visits are never "unassigned".
const FILTERS_FOR_FIELD: FieldVisitFilter[] = ["active", "today", "overdue", "upcoming", "done"];
const FILTERS_FOR_SUPERVISORS: FieldVisitFilter[] = ["active", "unassigned", "overdue", "today", "upcoming", "done"];

/**
 * @component FieldVisitsView
 * @description Field visits page. A field agent sees their own visits (all open / today / overdue / upcoming / done), checks in at the address (the location is optional) and records
 * what happened. Admin, Manager and Agency owner see the whole queue, assign unassigned visits to a field agent and cancel visits. Filter, search and page live in the URL.
 */
export const FieldVisitsView = () => {
  const { data: me } = useMe();
  const isField = me?.role === "FIELD_AGENT";
  const params = useFieldVisitsParams();
  const filter = params.filters.filter as FieldVisitFilter;
  const today = todayIst();

  const { data, isPending, isError, error, isPlaceholderData } = useGetFieldVisits({ q: params.q, filter, page: params.page, pageSize: PAGE_SIZE });
  const checkIn = useCheckInFieldVisit();
  const assign = useAssignFieldVisit();
  const cancel = useCancelFieldVisit();

  // Which dialog is open and for which visit.
  const [recording, setRecording] = useState<FieldVisitItem | null>(null);
  const [assigning, setAssigning] = useState<FieldVisitItem | null>(null);
  const [cancelling, setCancelling] = useState<FieldVisitItem | null>(null);
  // Field agents are only needed once the Assign dialog opens.
  const { data: agents = [] } = useGetFieldAgents(!!assigning);

  // Asks for a location first (optional), then checks in; the button shows a spinner for the whole wait.
  const [locating, setLocating] = useState<string | null>(null);
  const handleCheckIn = async (v: FieldVisitItem) => {
    setLocating(v.id);
    const pos = await getPosition();
    setLocating(null);
    checkIn.mutate({ id: v.id, lat: pos?.lat, lng: pos?.lng, customerName: v.customerName });
  };

  const columns = useMemo(
    () =>
      getFieldVisitsColumns({
        isField,
        today,
        onCheckIn: handleCheckIn,
        onRecord: setRecording,
        onAssign: setAssigning,
        onCancel: setCancelling,
        checkingInId: locating ?? (checkIn.isPending ? (checkIn.variables?.id ?? null) : null),
        cancellingId: cancel.isPending ? (cancel.variables?.id ?? null) : null,
      }),
    // handleCheckIn only uses stable setters and the mutation, so it is safe to leave out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isField, today, locating, checkIn.isPending, checkIn.variables, cancel.isPending, cancel.variables],
  );

  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;
  const from = data && data.total ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.page * data.pageSize, data.total) : 0;
  const filters = isField ? FILTERS_FOR_FIELD : FILTERS_FOR_SUPERVISORS;

  const toolbar = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup variant="outline" value={[filter]} onValueChange={(v) => v[0] && params.setFilter("filter", String(v[0]))} aria-label="Visit filter">
          {filters.map((f) => (
            <ToggleGroupItem key={f} value={f}>
              {FIELD_VISIT_FILTER_LABELS[f]}
              {data && <span className="text-xs text-muted-foreground tabular-nums">{data.counts[f]}</span>}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {params.hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={params.clearFilters}>
            Clear filters
          </Button>
        )}
        <EntitySearch value={params.searchInput} onChange={params.setSearchInput} placeholder="Search customer, loan no., area, pin or mobile" />
      </div>
      {data && <p className="text-sm text-muted-foreground">{data.total ? `Showing ${from}–${to} of ${data.total} visits` : "No visits"}</p>}
    </div>
  );

  return (
    <EntityContainer
      header={
        <EntityHeader
          title={isField ? "My visits" : "Field visits"}
          description={
            isField
              ? "Customers to visit, with where to go. Check in when you arrive and record what happened. Visits are allowed between 8 AM and 7 PM."
              : "Cases sent to the field, from callers who could not reach the customer or from a manager. Assign each one to a field agent."
          }
        />
      }
      search={toolbar}
      pagination={<EntityPagination page={params.page} totalPages={totalPages} onPageChange={params.setPage} disabled={isPlaceholderData} />}
    >
      {isPending ? (
        <LoadingView message="Loading visits…" />
      ) : isError ? (
        <ErrorView message={getErrorMessage(error, "Couldn't load visits.")} />
      ) : data.items.length === 0 ? (
        <EntityEmptyView
          empty_label="No visits"
          message={
            params.hasActiveFilters || filter !== "active"
              ? "No visits match this filter."
              : isField
                ? "Nothing to visit right now. New visits show up here when a manager assigns them to you."
                : "No case is waiting for a field visit. A case lands here after three calls could not reach the customer, or when you send it from the case page."
          }
        />
      ) : (
        <DataTable className={cn(isPlaceholderData && "opacity-60")} columns={columns} rows={data.items} startIndex={(data.page - 1) * data.pageSize} getRowKey={(v) => v.id} />
      )}

      <FieldVisitOutcomeDialog visit={recording} onOpenChange={(open) => !open && setRecording(null)} />

      <AssignFieldAgentDialog
        open={!!assigning}
        onOpenChange={(open) => !open && setAssigning(null)}
        title={assigning?.fieldAgent ? "Reassign visit" : "Assign visit"}
        description={assigning ? `${assigning.customerName} · ${assigning.agreementNo}` : undefined}
        submitLabel="Save"
        pending={assign.isPending}
        agents={agents}
        initialAgentId={assigning?.fieldAgent?.id ?? ""}
        initialDueOn={assigning && assigning.dueOn >= today ? assigning.dueOn : today}
        onSubmit={({ fieldAgentId, dueOn }) => assigning && assign.mutate({ id: assigning.id, fieldAgentId, dueOn, customerName: assigning.customerName }, { onSuccess: () => setAssigning(null) })}
      />

      <AlertDialog open={!!cancelling} onOpenChange={(open) => !open && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel the visit to {cancelling?.customerName}?</AlertDialogTitle>
            <AlertDialogDescription>The case leaves the field queue. You can send it to the field again from the case page.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep visit</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (cancelling) cancel.mutate({ id: cancelling.id, customerName: cancelling.customerName });
                setCancelling(null);
              }}
            >
              Cancel visit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </EntityContainer>
  );
};
