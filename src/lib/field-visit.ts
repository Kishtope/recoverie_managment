import { FIELD_VISIT_WINDOW } from "@/lib/constants";

// Statuses in which a visit still needs work (one such visit per loan).
export const ACTIVE_VISIT_STATUSES = ["OPEN", "ASSIGNED", "CHECKED_IN"] as const;

// A visit is active until it is completed or cancelled.
export const isActiveVisitStatus = (status: string) => (ACTIVE_VISIT_STATUSES as readonly string[]).includes(status);

// Hour of `now` on the Indian clock, whatever timezone the server runs in.
const istHour = (now: Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  return Number(parts.find((p) => p.type === "hour")?.value);
};

// True when a visit may be checked in or recorded right now (08:00 up to 19:00 IST by default); `now` and `window` are injectable for tests.
export const isWithinFieldWindow = (now: Date = new Date(), window: { startHour: number; endHour: number } = FIELD_VISIT_WINDOW) => {
  const hour = istHour(now);
  return hour >= window.startHour && hour < window.endHour;
};

// 24-hour clock hour as "8 AM" / "7 PM".
const hourLabel = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour % 24 < 12 ? "AM" : "PM"}`;

// The message returned with a 403 when a visit is recorded outside the window.
export const fieldWindowMessage = (window: { startHour: number; endHour: number } = FIELD_VISIT_WINDOW) =>
  `Field visits are allowed between ${hourLabel(window.startHour)} and ${hourLabel(window.endHour)}`;

// What a loan must look like for a field visit to be created (RBI fair-practice: no visits on disputed or closed cases, none for customers who asked not to be contacted).
export type VisitEligibilityInput = { loanStatus: "ACTIVE" | "CLOSED"; escalatedAt: Date | null; doNotCall: boolean };

// Returns why a loan cannot be sent to the field, or null when it can.
export const visitBlockReason = (loan: VisitEligibilityInput): string | null => {
  if (loan.loanStatus === "CLOSED") return "This loan is closed";
  if (loan.escalatedAt) return "This case is in dispute, so it cannot go to the field";
  if (loan.doNotCall) return "The customer asked not to be contacted";
  return null;
};

// The visits table status after assigning (or un-assigning) a field agent: a visit already checked in stays checked in.
export const statusAfterAssign = (current: string, hasAgent: boolean) =>
  current === "CHECKED_IN" ? "CHECKED_IN" : hasAgent ? "ASSIGNED" : "OPEN";
