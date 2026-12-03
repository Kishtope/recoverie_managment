import { useUrlListParams, type FilterConfig } from "@/hooks/use-url-list-params";
import { PART_PAYMENT_FILTERS } from "@/features/part-payments/types";
import { DPD_FILTER_CHOICES } from "@/lib/dpd-bucket";
import { FOLLOW_UP_PARTIES, FOLLOW_UP_TABS } from "../types";

// The active tab, the Part payment chip and search kept in the URL (?party=&tab=&plans=&q=&page=); defaults are never written.
const FOLLOW_UP_FILTERS: FilterConfig = {
  // Which list: our own customers or retailer-held customers; every tab below is filtered by it.
  party: { default: "customer", values: FOLLOW_UP_PARTIES },
  tab: { default: "new", values: FOLLOW_UP_TABS },
  // Chip of the Part payment tab only (active / overdue / done); ignored by the other tabs.
  plans: { default: "active", values: PART_PAYMENT_FILTERS },
  // DPD range of the loan tabs (a bucket or "under 50 / 60 / 90"); not used by the Part payment tab.
  dpd: { default: "all", values: ["all", ...DPD_FILTER_CHOICES] },
};

// Tab, search and page for the agent's Follow-ups list.
export const useFollowUpsParams = () => useUrlListParams(FOLLOW_UP_FILTERS);
