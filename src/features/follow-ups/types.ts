// The tabs of the agent's Follow-ups page, in display order. This mirrors FOLLOW_UP_TABS in lib/follow-up-where.ts (keep them in step); "part-payment" is not a loans filter, it lists part-payment plans from its own API.
export const FOLLOW_UP_TABS = ["new", "today", "post", "closed", "part-payment"] as const;
export type FollowUpTabValue = (typeof FOLLOW_UP_TABS)[number];

// Tab label and the one-line meaning shown under the tabs.
export const FOLLOW_UP_TAB_INFO: Record<FollowUpTabValue, { label: string; hint: string }> = {
  new: { label: "New", hint: "New customers nobody has called yet." },
  today: { label: "Today", hint: "Customers due for a call today (or earlier) that you have not called yet." },
  post: { label: "Post", hint: "Customers you have already called; the next call is still ahead." },
  closed: { label: "Closed", hint: "Closed cases." },
  "part-payment": { label: "Part payment", hint: "Customers who agreed to pay in parts. They also stay in New / Today / Post by their follow-up date." },
};

// The two lists the page is split into: our own customers, and customers held by a retailer.
export const FOLLOW_UP_PARTIES = ["customer", "retailer"] as const;
export type FollowUpParty = (typeof FOLLOW_UP_PARTIES)[number];

// Label and the noun used in the "· N customers" summary for each party.
export const FOLLOW_UP_PARTY_INFO: Record<FollowUpParty, { label: string; noun: string; plural: string }> = {
  customer: { label: "Customers", noun: "customer", plural: "customers" },
  retailer: { label: "Retailers", noun: "retailer customer", plural: "retailer customers" },
};
