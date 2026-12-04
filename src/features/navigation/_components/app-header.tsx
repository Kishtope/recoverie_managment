"use client";

import { Fragment } from "react";
import { Spinner } from "@/components/ui/spinner";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { format } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useMe } from "@/features/auth/hooks/use-me";
import { getLoan } from "@/features/cases/api";
import { NotificationBell } from "@/features/notifications/_components/notification-bell";
import { ROLE_LABELS, isWorkerRole } from "@/lib/constants";

// Display names for the first URL segment of each module; unknown segments fall back to a capitalised slug.
const SECTION_TITLES: Record<string, string> = {
  calls: "Calls",
  cases: "Cases",
  cutover: "Cut-over",
  "follow-ups": "Follow-ups",
  imports: "Imports",
  performance: "Performance",
  scorecards: "Performance",
  collection: "Collection",
  settings: "Settings",
  team: "Team",
};

type Crumb = { label: string; href?: string };

// Builds the breadcrumb trail from the pathname: Dashboard > Module > Details (the last crumb is the current page, so it has no link).
// `detailLabel` replaces "Details" once the record's name is known (the customer name on a case page).
const getCrumbs = (pathname: string, isAgent: boolean, detailLabel?: string): Crumb[] => {
  let [section, id] = pathname.split("/").filter(Boolean);
  if (!section) return [{ label: "Dashboard" }];
  if (section === "account" && id === "password") return [{ label: "Dashboard", href: "/" }, { label: "Change password" }];

  // Workers have no Cases page (their list is Follow-ups), so case details sit under it.
  if (section === "cases" && isAgent) section = "follow-ups";
  const sectionLabel = section === "cases" && isAgent ? "My cases" : section === "calls" && isAgent ? "My calls" : (SECTION_TITLES[section] ?? section.charAt(0).toUpperCase() + section.slice(1));
  const trail: Crumb[] = [{ label: "Dashboard", href: "/" }];
  if (id) {
    trail.push({ label: sectionLabel, href: `/${section}` }, { label: detailLabel ?? "Details" });
  } else {
    trail.push({ label: sectionLabel });
  }
  return trail;
};

/**
 * @component AppHeader
 * @description Sticky top bar for every signed-in page: sidebar toggle, a breadcrumb that follows the current route,
 * and the user's role plus today's date on the right (hidden on small screens to keep the bar uncluttered).
 */
export const AppHeader = () => {
  const pathname = usePathname();
  const { data: me, isPending } = useMe();
  // On a case page the last crumb shows the customer's name; same query key as the page itself, so no extra request.
  const [firstSegment, secondSegment] = pathname.split("/").filter(Boolean);
  const caseId = firstSegment === "cases" ? secondSegment : undefined;
  const { data: caseData } = useQuery({ queryFn: () => getLoan(caseId as string), queryKey: ["get-loan", caseId], enabled: !!caseId });
  const crumbs = getCrumbs(pathname, isWorkerRole(me?.role), caseData?.customer.name);

  return (
    <header className="sticky top-0 z-50 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur supports-backdrop-filter:bg-background/70">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="h-5 data-vertical:self-center" />

      <Breadcrumb className="min-w-0 flex-1">
        <BreadcrumbList className="h-full flex-nowrap items-center">
          {crumbs.map((crumb, index) => {
            const isLast = index === crumbs.length - 1;
            return (
              <Fragment key={`${index}-${crumb.label}`}>
                {index > 0 && <BreadcrumbSeparator />}
                <BreadcrumbItem className="min-w-0 items-center">
                  {isLast || !crumb.href ? (
                    <BreadcrumbPage className="truncate font-heading text-base leading-none pt-1">{crumb.label}</BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink render={<Link href={crumb.href} />} className="truncate">
                      {crumb.label}
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
              </Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>

      <NotificationBell />

      <div className="hidden shrink-0 items-center gap-3 sm:flex">
        <span className="text-sm text-muted-foreground">{format(new Date(), "EEE, dd MMM yyyy")}</span>
        {isPending ? <Badge variant="secondary"><Spinner data-icon="inline-start" />Loading…</Badge> : me && <Badge variant="secondary">{ROLE_LABELS[me.role]}</Badge>}
      </div>
    </header>
  );
};
