"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FOLLOW_UP_PARTIES, FOLLOW_UP_PARTY_INFO, FOLLOW_UP_TAB_INFO, FOLLOW_UP_TABS, type FollowUpParty, type FollowUpTabValue } from "../types";

/**
 * @component PartyTabs
 * @description Customers / Retailers as default shadcn tabs: picks which list the page below shows.
 */
export const PartyTabs = ({ value, onChange }: { value: FollowUpParty; onChange: (party: FollowUpParty) => void }) => (
  <Tabs value={value} onValueChange={(v) => onChange(v as FollowUpParty)}>
    <TabsList>
      {FOLLOW_UP_PARTIES.map((p) => (
        <TabsTrigger key={p} value={p}>
          {FOLLOW_UP_PARTY_INFO[p].label}
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
);

/**
 * @component FollowUpTabs
 * @description New, Today, Post, Closed and Part payment as default shadcn tabs.
 */
export const FollowUpTabs = ({ value, onChange }: { value: FollowUpTabValue; onChange: (tab: FollowUpTabValue) => void }) => (
  <Tabs value={value} onValueChange={(v) => onChange(v as FollowUpTabValue)}>
    <TabsList>
      {FOLLOW_UP_TABS.map((t) => (
        <TabsTrigger key={t} value={t}>
          {FOLLOW_UP_TAB_INFO[t].label}
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
);
