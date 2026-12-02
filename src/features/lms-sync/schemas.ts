import { z } from "zod";

// Body of "start an EMI due report": the day to build it for (defaults to today in the route when left out).
export const startEmiReportSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be yyyy-MM-dd").optional(),
});

// Body of "sync from a report": a dry run unless `apply` is explicitly true.
export const syncEmiReportSchema = z.object({
  apply: z.boolean().default(false),
});
