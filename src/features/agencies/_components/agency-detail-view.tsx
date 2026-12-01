"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, MailIcon, MapPinIcon, PencilIcon, PhoneIcon, PowerIcon, PowerOffIcon, UserRoundIcon } from "lucide-react";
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { DataTable } from "@/components/data-table";
import { EntityEmptyView } from "@/components/entity-components/entity-empty-view";
import { ErrorView } from "@/components/entity-components/error-view";
import { LoadingView } from "@/components/entity-components/loading-view";
import { getErrorMessage } from "@/lib/get-error-message";
import { getInitials } from "@/lib/get-initials";
import { cn } from "@/lib/utils";
import { useGetAgency } from "../hooks/use-get-agencies";
import { useUpdateAgency } from "../hooks/use-agency-mutations";
import { AgencyFormDialog } from "./agency-form-dialog";
import { AgencyStatusBadge } from "./agencies-table";
import { AgreementEnd } from "./agreement-end";
import { agencyMembersColumns } from "./agency-members-table";

// One labelled line of the contact card: icon, small muted label, then the value (or "-").
const DetailRow = ({ icon: Icon, label, children }: { icon: typeof PhoneIcon; label: string; children: React.ReactNode }) => (
  <div className="flex min-w-0 items-start gap-3">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
      <Icon className="size-4" />
    </span>
    <div className="flex min-w-0 flex-col">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 text-sm font-medium wrap-break-word">{children}</span>
    </div>
  </div>
);

// One headline figure of the summary strip: label, big value and an optional extra line or progress bar below it.
const Tile = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => (
  <div className={cn("flex min-w-0 flex-col gap-1 rounded-xl bg-muted/50 p-4", className)}>
    <span className="text-xs text-muted-foreground">{label}</span>
    {children}
  </div>
);

/**
 * @component AgencyDetailView
 * @description One agency (Admin): a header with its name, status and actions, a summary strip (members, case load, commission, agreement),
 * contact and coverage cards, and the table of people working under it.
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

  // Branches the agency covers, grouped under their company.
  const coverage = [...Map.groupBy(a.access, (x) => x.company)];
  // How full the agency's case limit is (null when no limit is set).
  const usedPct = a.maxActiveCases ? Math.min(100, Math.round((a.activeCases / a.maxActiveCases) * 100)) : null;
  const place = [a.city, a.state].filter(Boolean).join(", ");

  return (
    <div className="h-full min-w-0 p-4 md:px-10 md:py-6">
      <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6">
        <Button variant="ghost" size="sm" className="w-fit" nativeButton={false} render={<Link href="/agencies?tab=agencies" />}>
          <ArrowLeftIcon data-icon="inline-start" />
          Agencies
        </Button>

        <Card>
          <CardContent className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <Avatar className="size-14 rounded-2xl after:rounded-2xl">
                  <AvatarFallback className="rounded-2xl bg-primary font-heading text-xl text-primary-foreground">{getInitials(a.name)}</AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl">{a.name}</h1>
                    <AgencyStatusBadge status={a.status} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {a.owner ? `Owned by ${a.owner.name}` : "No owner yet"}
                    {place && ` · ${place}`}
                  </p>
                </div>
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
              <Tile label="Members">
                <span className="display-number text-3xl">{a.memberCount.toLocaleString("en-IN")}</span>
                <span className="text-xs text-muted-foreground">{a.memberCount === 1 ? "Person works here" : "People work here"}</span>
              </Tile>
              <Tile label="Active cases">
                <span className="display-number text-3xl">{a.activeCases.toLocaleString("en-IN")}</span>
                {usedPct !== null ? (
                  <div className="flex flex-col gap-1.5">
                    <Progress value={usedPct} />
                    <span className="text-xs text-muted-foreground">
                      {usedPct}% of {a.maxActiveCases?.toLocaleString("en-IN")} allowed
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">No case limit</span>
                )}
              </Tile>
              <Tile label="Commission">
                <span className="display-number text-3xl">{a.commissionPct === null ? "-" : `${a.commissionPct}%`}</span>
                <span className="text-xs text-muted-foreground">{a.commissionPct === null ? "Not set yet" : "Of money collected"}</span>
              </Tile>
              <Tile label="Agreement ends">
                <div className="text-lg font-medium">
                  <AgreementEnd end={a.agreementEnd} />
                </div>
                <span className="text-xs text-muted-foreground">{a.agreementStart ? `Started ${a.agreementStart}` : "No start date"}</span>
              </Tile>
            </div>
          </CardContent>
        </Card>

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Contact</CardTitle>
              <CardDescription>Who to reach and where the agency is based.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <DetailRow icon={UserRoundIcon} label="Contact person">{a.contactPerson ?? "-"}</DetailRow>
              <DetailRow icon={PhoneIcon} label="Mobile">{a.mobile ?? "-"}</DetailRow>
              <DetailRow icon={MailIcon} label="Email">{a.email ?? "-"}</DetailRow>
              <DetailRow icon={MapPinIcon} label="Address">{[a.address, place].filter(Boolean).join(", ") || "-"}</DetailRow>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Coverage</CardTitle>
              <CardDescription>Companies and branches this agency can be given cases from.</CardDescription>
            </CardHeader>
            <CardContent className="gap-4">
              {coverage.length ? (
                coverage.map(([company, rows]) => (
                  <div key={company} className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {company}
                      <span className="text-xs font-normal text-muted-foreground">
                        {rows.length} {rows.length === 1 ? "branch" : "branches"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rows.map((r) => (
                        <Badge key={r.branch} variant="outline">{r.branch}</Badge>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No company or branch is set, so this agency has no restriction.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg">Members</h2>
            <Badge variant="secondary">{members.length}</Badge>
          </div>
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
