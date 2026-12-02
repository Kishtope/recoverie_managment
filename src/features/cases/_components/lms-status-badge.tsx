import { Badge } from "@/components/ui/badge";
import type { LmsScheduleStatus } from "../types";

/**
 * @component LmsStatusBadge
 * @description Pill for where one EMI stands. Brand tokens only: Paid uses the leaf green kept for success, Overdue the destructive tone, Upcoming a quiet outline.
 * @param status The EMI's state today (paid, overdue, due today or upcoming).
 */
export const LmsStatusBadge = ({ status }: { status: LmsScheduleStatus }) => {
  if (status === "PAID") return <Badge className="bg-success text-success-foreground">Paid</Badge>;
  if (status === "OVERDUE") return <Badge variant="destructive">Overdue</Badge>;
  if (status === "DUE_TODAY") return <Badge>Due today</Badge>;
  return <Badge variant="outline">Upcoming</Badge>;
};
