"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, CalendarRangeIcon, MailIcon, MapPinIcon, PencilIcon, PercentIcon, PhoneIcon, PowerIcon, PowerOffIcon, UserRoundIcon } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { DataTable } from "@/components/data-table";
import { EntityEmptyView } from "@/components/entity-components/entity-empty-view";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { getErrorMessage } from "@/lib/get-error-message";
import { useGetAgency } from "../hooks/use-get-agencies";
import { useUpdateAgency } from "../hooks/use-agency-mutations";
import { AgencyFormDialog } from "./agency-form-dialog";
import { AgencyStatusBadge } from "./agencies-table";
import { AgreementEnd } from "./agreement-end";
import { agencyMembersColumns } from "./agency-members-table";

// One labelled fact on the agency card (icon, then the value or "-").
const Fact = ({ icon: Icon, children }: { icon: typeof PhoneIcon; children: React.ReactNode }) => (
  <div className="flex min-w-0 items-start gap-2 text-sm">
    <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
    <span className="min-w-0 wrap-break-word">{children}</span>
  </div>
);

/**
 * @component AgencyDetailView
 * @description One agency (Admin): its details, terms and coverage with Edit and Activate / Deactivate, and the table of people working under it.
 * @param id The agency id from the route.
 */
export const AgencyDetailView = ({ id }: { id: string }) => {
  const query = useGetAgency(id);
  const update = useUpdateAgency();
  const [editing, setEditing] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  if (query.isPending) return <LoadingView message="Loading agency…" />;
  if (query.isError) return <ErrorView message={getErrorMessage(query.error, "Couldn't load this agency.")} />;
  const { agency: a, members } = query.data;

  // Companies the agency covers, with how many branches of each.
  const coverage = [...Map.groupBy(a.access, (x) => x.company)].map(([company, rows]) => `${company} · ${rows.length} ${rows.length === 1 ? "branch" : "branches"}`);

  return (
    <div className="h-full min-w-0 p-4 md:px-10 md:py-6">
      <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6">
        <Button variant="ghost" size="sm" className="w-fit" nativeButton={false} render={<Link href="/agencies?tab=agencies" />}>
          <ArrowLeftIcon data-icon="inline-start" />
          Agencies
        </Button>

        <Card>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl">{a.name}</h1>
                  <AgencyStatusBadge status={a.status} />
                </div>
                <p className="text-sm text-muted-foreground">
                  {a.memberCount.toLocaleString("en-IN")} {a.memberCount === 1 ? "member" : "members"} · {a.activeCases.toLocaleString("en-IN")} active {a.activeCases === 1 ? "case" : "cases"}
                  {a.maxActiveCases !== null && ` of ${a.maxActiveCases.toLocaleString("en-IN")} allowed`}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                  <PencilIcon data-icon="inline-start" />
                  Edit
                </Button>
                {a.status === "ACTIVE" ? (
                  <Button variant="outline" size="sm" disabled={update.isPending} onClick={() => setDeactivating(true)}>
                    {update.isPending ? <Spinner data-icon="inline-start" /> : <PowerOffIcon data-icon="inline-start" />}
                    Deactivate
                  </Button>
                ) : (
                  <Button variant="accent" size="sm" disabled={update.isPending} onClick={() => update.mutate({ id: a.id, agencyName: a.name, status: "ACTIVE" })}>
                    {update.isPending ? <Spinner data-icon="inline-start" /> : <PowerIcon data-icon="inline-start" />}
                    Activate
                  </Button>
                )}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Fact icon={UserRoundIcon}>{a.owner?.name ?? "No owner yet"}</Fact>
              <Fact icon={PhoneIcon}>{[a.contactPerson, a.mobile].filter(Boolean).join(" · ") || "-"}</Fact>
              <Fact icon={MailIcon}>{a.email ?? "-"}</Fact>
              <Fact icon={MapPinIcon}>{[a.city, a.state, a.address].filter(Boolean).join(" · ") || "-"}</Fact>
              <Fact icon={PercentIcon}>{a.commissionPct === null ? "No commission set" : `${a.commissionPct}% commission`}</Fact>
              <Fact icon={CalendarRangeIcon}>
                <AgreementEnd end={a.agreementEnd} />
                {a.agreementStart && <span className="text-xs text-muted-foreground">Started {a.agreementStart}</span>}
              </Fact>
            </div>
            <div className="flex flex-col gap-2">
              <span className="kicker text-muted-foreground">Coverage</span>
              {coverage.length ? (
                <div className="flex flex-wrap gap-2">
                  {coverage.map((c) => (
                    <Badge key={c} variant="secondary">{c}</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No company or branch is set, so this agency has no restriction.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <h2 className="text-lg">Members</h2>
          {members.length === 0 ? (
            <EntityEmptyView empty_label="No members" message="Nobody works under this agency yet. Set the agency on a user from the Team page." />
          ) : (
            <DataTable columns={agencyMembersColumns} rows={members} getRowKey={(m) => m.id} />
          )}
        </div>
      </div>

      <AgencyFormDialog open={editing} onOpenChange={setEditing} agency={a} />

      <AlertDialog open={deactivating} onOpenChange={setDeactivating}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate {a.name}?</AlertDialogTitle>
            <AlertDialogDescription>It stops getting new cases. The cases and people it already has stay with it, and you can activate it again at any time.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                update.mutate({ id: a.id, agencyName: a.name, status: "INACTIVE" });
                setDeactivating(false);
              }}
            >
              Deactivate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
