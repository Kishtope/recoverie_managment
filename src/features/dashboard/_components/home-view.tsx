"use client";

import { useEffect, Suspense } from "react";
import { useRouter } from "next/navigation";
import { isWorkerRole } from "@/lib/constants";
import { LoadingView } from "@/components/entity-components/loading-view";
import { useMe } from "@/features/auth/hooks/use-me";
import { AgentDashboard } from "./agent-dashboard";
import { TeamDashboard } from "./team-dashboard";

/**
 * @component HomeView
 * @description The home page picks its dashboard by role: agents get their own, Admin / Manager / Agency owner get the team dashboard.
 * The team dashboard keeps its filters in the URL, so it is wrapped in Suspense.
 */
export const HomeView = () => {
  const { data: me } = useMe();
  const router = useRouter();
  // A field agent has no dashboard: their home is the visit list.
  useEffect(() => {
    if (me?.role === "FIELD_AGENT") router.replace("/field-visits");
  }, [me?.role, router]);
  if (!me || me.role === "FIELD_AGENT") return <LoadingView message="Loading dashboard…" />;
  if (isWorkerRole(me.role)) return <AgentDashboard />;
  return (
    <Suspense fallback={<LoadingView message="Loading dashboard…" />}>
      <TeamDashboard />
    </Suspense>
  );
};
