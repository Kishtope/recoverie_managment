"use client";

import { useMemo, useState } from "react";
import { DataTable } from "@/components/data-table";
import { EntityContainer } from "@/components/entity-components/entity-container";
import { EntityEmptyView } from "@/components/entity-components/entity-empty-view";
import { EntityHeader } from "@/components/entity-components/entity-header";
import { EntityPagination } from "@/components/entity-components/entity-pagination";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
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
import { getErrorMessage } from "@/lib/get-error-message";
import { useGetBroadcasts, useSendBroadcast } from "../hooks/use-broadcasts";
import type { BroadcastItem } from "../types";
import { BroadcastDetailDialog } from "./broadcast-detail-dialog";
import { BroadcastFormDialog } from "./broadcast-form-dialog";
import { getBroadcastColumns } from "./broadcasts-table";

const PAGE_SIZE = 10;

/**
 * @component BroadcastsView
 * @description Admin page for bulk WhatsApp / SMS messages: the list of broadcasts with their results, a form for a new one, a detail view of its recipients and the
 * Send / Retry action (which asks first, since a message to customers can't be taken back).
 */
export const BroadcastsView = () => {
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<BroadcastItem | null>(null);
  const send = useSendBroadcast();

  // Polls every few seconds while any broadcast on screen is still sending, so its counts move without a reload.
  const [sendingOnScreen, setSendingOnScreen] = useState(false);
  const { data, isPending, isError, error, isPlaceholderData } = useGetBroadcasts(page, PAGE_SIZE, { refetchInterval: sendingOnScreen || send.isPending ? 3000 : false });
  const anySending = !!data?.items.some((b) => b.status === "SENDING");
  if (anySending !== sendingOnScreen) setSendingOnScreen(anySending);

  const columns = useMemo(
    () => getBroadcastColumns({ onView: (b) => setViewingId(b.id), onSend: setConfirming, sendingId: send.isPending ? (send.variables?.id ?? null) : null }),
    [send.isPending, send.variables],
  );

  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;
  const from = data && data.total ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.page * data.pageSize, data.total) : 0;

  return (
    <EntityContainer
      header={<EntityHeader title="Broadcast" description="Send one WhatsApp or SMS message to many customers." newButtonLabel="New broadcast" onNew={() => setFormOpen(true)} />}
      search={data ? <p className="text-sm text-muted-foreground">{data.total ? `Showing ${from}–${to} of ${data.total} broadcasts` : "No broadcasts"}</p> : undefined}
      pagination={data && totalPages > 1 ? <EntityPagination page={page} totalPages={totalPages} onPageChange={setPage} disabled={isPlaceholderData} /> : undefined}
    >
      {isPending ? (
        <LoadingView message="Loading broadcasts…" />
      ) : isError ? (
        <ErrorView message={getErrorMessage(error, "Couldn't load broadcasts.")} />
      ) : data.items.length === 0 ? (
        <EntityEmptyView message="No broadcasts yet. Create one to message many customers at once." label="broadcast" onNew={() => setFormOpen(true)} />
      ) : (
        <DataTable columns={columns} rows={data.items} getRowKey={(b) => b.id} startIndex={(data.page - 1) * data.pageSize} className={isPlaceholderData ? "opacity-60" : undefined} />
      )}

      <BroadcastFormDialog open={formOpen} onOpenChange={setFormOpen} />
      <BroadcastDetailDialog broadcastId={viewingId} onClose={() => setViewingId(null)} />

      <AlertDialog open={!!confirming} onOpenChange={(open) => !open && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirming?.status === "DRAFT" ? "Send this broadcast?" : "Retry the failed messages?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirming?.status === "DRAFT"
                ? `"${confirming?.name}" goes to ${confirming?.total} ${confirming?.total === 1 ? "customer" : "customers"} on ${confirming?.channel === "SMS" ? "SMS" : "WhatsApp"}. Messages can't be taken back once sent.`
                : `Only the recipients that failed last time are tried again; the ones already sent are not messaged twice.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirming) send.mutate({ id: confirming.id, name: confirming.name });
                setConfirming(null);
              }}
            >
              {confirming?.status === "DRAFT" ? "Send" : "Retry"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </EntityContainer>
  );
};
