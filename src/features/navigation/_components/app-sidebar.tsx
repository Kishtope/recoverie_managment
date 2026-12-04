"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BriefcaseIcon, Building2Icon, CalendarClockIcon, MapPinIcon, MegaphoneIcon, PackageIcon, RocketIcon, LayoutDashboardIcon, MessageSquareTextIcon, PhoneIcon, SettingsIcon, StoreIcon, TrendingUpIcon, TrophyIcon, UploadIcon, UsersIcon } from "lucide-react";
import type { Role } from "@/generated/prisma/client";
import { isWorkerRole } from "@/lib/constants";
import { useMe } from "@/features/auth/hooks/use-me";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { NavUser } from "./nav-user";

// Pages reachable from the sidebar, in display order; `roles` omitted = everyone. Display only: the API enforces access.
// `agentTitle` is the label an agent sees instead of `title` (their cases are all their own).
type NavItem = { title: string; agentTitle?: string; href: string; icon: typeof UsersIcon; roles?: Role[] };
const NAV_ITEMS: NavItem[] = [
  { title: "Dashboard", href: "/", icon: LayoutDashboardIcon, roles: ["ADMIN", "MANAGER", "AGENCY_OWNER", "AGENT", "CALLER"] },
  { title: "Cases", href: "/cases", icon: BriefcaseIcon, roles: ["ADMIN", "MANAGER", "AGENCY_OWNER"] },
  { title: "Follow-ups", href: "/follow-ups", icon: CalendarClockIcon, roles: ["AGENT", "CALLER"] },
  // TODO: Calls module is hidden from the sidebar for now (the page and API still exist). We will add it back in a future feature module.
  // { title: "Calls", agentTitle: "My calls", href: "/calls", icon: PhoneIcon, roles: ["ADMIN", "MANAGER", "AGENCY_OWNER", "AGENT", "CALLER"] },
  { title: "Field visits", agentTitle: "My visits", href: "/field-visits", icon: MapPinIcon, roles: ["ADMIN", "MANAGER", "AGENCY_OWNER", "FIELD_AGENT"] },
  { title: "Collection", href: "/collection", icon: TrendingUpIcon, roles: ["ADMIN", "MANAGER", "AGENCY_OWNER"] },
  { title: "Performance", href: "/performance", icon: TrophyIcon, roles: ["ADMIN", "MANAGER", "AGENCY_OWNER"] },
  { title: "Imports", href: "/imports", icon: UploadIcon, roles: ["ADMIN"] },
  { title: "Retailers", href: "/retailers", icon: StoreIcon, roles: ["ADMIN"] },
  { title: "Products", href: "/products", icon: PackageIcon, roles: ["ADMIN"] },
  { title: "Broadcast", href: "/broadcasts", icon: MegaphoneIcon, roles: ["ADMIN"] },
  { title: "Agencies", href: "/agencies", icon: Building2Icon, roles: ["ADMIN"] },
  { title: "Team", href: "/team", icon: UsersIcon, roles: ["ADMIN", "MANAGER", "AGENCY_OWNER"] },
  { title: "Questions", href: "/questions", icon: MessageSquareTextIcon, roles: ["ADMIN"] },
  // TODO: Remove the cut-over page once we have a team management feature. For now, the cut-over page is just a placeholder and not linked anywhere.
  // { title: "Cut-over", href: "/cutover", icon: RocketIcon, roles: ["ADMIN"] },
  { title: "Settings", href: "/settings", icon: SettingsIcon, roles: ["ADMIN"] },
];

/**
 * @component AppSidebar
 * @description App navigation: brand logo + name in the header, all page links in the content, and the user menu in the footer.
 * Collapses to an icon rail (logo mark only) on desktop.
 */
export const AppSidebar = () => {
  const pathname = usePathname();
  const { data: me } = useMe();
  const items = NAV_ITEMS.filter((item) => !item.roles || (me && item.roles.includes(me.role)));

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" />} className="hover:bg-transparent">
              <Image src="/brand/mark-dark.svg" alt="" width={32} height={32} unoptimized className="size-8 shrink-0" />
              <div className="grid flex-1 text-left leading-tight"><span className="font-heading text-lg">KishtoPe</span><span className="truncate text-xs text-sidebar-foreground/70">collection</span></div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Modules</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map(({ title: defaultTitle, agentTitle, href, icon: Icon }) => {
                const title = (isWorkerRole(me?.role) || me?.role === "FIELD_AGENT") && agentTitle ? agentTitle : defaultTitle;
                return (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton
                    tooltip={title}
                    className="rounded-full data-active:bg-sidebar-primary data-active:font-semibold data-active:text-sidebar-primary-foreground data-active:hover:bg-sidebar-primary data-active:hover:text-sidebar-primary-foreground"
                    isActive={href === "/" ? pathname === "/" : pathname.startsWith(href) || (href === "/follow-ups" && pathname.startsWith("/cases") && me?.role !== "FIELD_AGENT") || (href === "/field-visits" && pathname.startsWith("/cases") && me?.role === "FIELD_AGENT")}
                    render={<Link href={href} />}
                  >
                    <Icon />
                    <span>{title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
};
