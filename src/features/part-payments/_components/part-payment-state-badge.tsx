import { Badge } from "@/components/ui/badge";
import type { PartPaymentItem } from "../types";

// "1 day" / "3 days".
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/**
 * @component PartPaymentStateBadge
 * @description Where a part-payment plan stands, in one pill: "Due today", "Due in 3 days" or "Overdue by 2 days" for open plans; "Completed" or "Cancelled" otherwise.
 * @param item The plan with its state and days left.
 */
export const PartPaymentStateBadge = ({ item }: { item: Pick<PartPaymentItem, "state" | "daysLeft"> }) => {
  if (item.state === "COMPLETED") return <Badge className="bg-success text-success-foreground">Completed</Badge>;
  if (item.state === "CANCELLED") return <Badge variant="secondary">Cancelled</Badge>;
  if (item.state === "OVERDUE") return <Badge variant="destructive">Overdue by {days(-item.daysLeft)}</Badge>;
  if (item.daysLeft === 0) return <Badge>Due today</Badge>;
  return <Badge variant="outline">Due in {days(item.daysLeft)}</Badge>;
};
