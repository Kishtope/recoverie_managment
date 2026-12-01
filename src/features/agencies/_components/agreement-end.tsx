import { differenceInCalendarDays, format, parse } from "date-fns";
import { Badge } from "@/components/ui/badge";

// Days from today within which an agreement counts as "ending soon".
const SOON_DAYS = 30;

/**
 * @component AgreementEnd
 * @description Shows when an agency's agreement ends, so expiry is easy to spot in a list: the date alone when it is far off, an outlined
 * "N days left" pill within 30 days, and a destructive "Expired" pill once it has passed. "-" when no end date is set.
 * @param end The agreement end day as "yyyy-MM-dd", or null.
 */
export const AgreementEnd = ({ end }: { end: string | null }) => {
  if (!end) return <span className="text-muted-foreground">-</span>;
  const date = parse(end, "yyyy-MM-dd", new Date());
  const left = differenceInCalendarDays(date, new Date());
  const label = format(date, "dd MMM yyyy");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="tabular-nums">{label}</span>
      {left < 0 ? (
        <Badge variant="destructive">Expired</Badge>
      ) : left <= SOON_DAYS ? (
        <Badge variant="outline">{left === 0 ? "Ends today" : `${left} ${left === 1 ? "day" : "days"} left`}</Badge>
      ) : null}
    </div>
  );
};
