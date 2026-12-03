import { z } from "zod";
import { BRANCHES, COMPANIES } from "@/lib/constants";
import { AGENCY_STATUSES } from "./types";

// An optional text field: spaces are trimmed and an empty string clears the value (stored as null).
const clearableText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

// A day as "yyyy-MM-dd", or null for "not set".
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date").nullable();

// The editable details of an agency. Everything but the name is optional; null clears a value.
const agencyFieldsSchema = z.object({
  name: z.string().trim().min(2, "Enter the agency name").max(80, "Keep the name under 80 characters"),
  ownerUserId: z.string().min(1).nullable(),
  contactPerson: clearableText(80, "Keep the name under 80 characters"),
  mobile: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{10}$/.test(v), "Enter a 10-digit mobile number")
    .transform((v) => (v === "" ? null : v)),
  email: z
    .string()
    .trim()
    .max(120, "Keep the email under 120 characters")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email")
    .transform((v) => (v === "" ? null : v)),
  address: clearableText(300, "Keep the address under 300 characters"),
  city: clearableText(60, "Keep the city under 60 characters"),
  state: clearableText(60, "Keep the state under 60 characters"),
  commissionPct: z.number({ error: "Enter a commission between 0 and 100" }).min(0, "Commission can't be negative").max(100, "Commission can't be above 100").nullable(),
  agreementStart: day,
  agreementEnd: day,
  maxActiveCases: z.number({ error: "Enter a whole number" }).int("Enter a whole number").min(1, "Enter at least 1").nullable(),
  access: z.array(z.object({ company: z.enum(COMPANIES), branch: z.enum(BRANCHES) })),
});

// The agreement cannot end before it starts (only checked when both days are given).
const datesInOrder = (v: { agreementStart?: string | null; agreementEnd?: string | null }) => !v.agreementStart || !v.agreementEnd || v.agreementEnd >= v.agreementStart;
const orderError = { message: "Agreement end can't be before the start", path: ["agreementEnd"] };

// A brand-new Agency owner login created together with the agency (same rules as the Team form's createUserSchema).
export const newOwnerSchema = z.object({
  name: z.string().trim().min(2, "Owner name must be at least 2 characters"),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid owner email address")),
  mobile: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{10}$/.test(v), "Enter a 10-digit mobile number")
    .transform((v) => (v === "" ? null : v)),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

// Body of POST /api/agencies: the name is required, the rest is optional. The owner is either an existing user (`ownerUserId`) or a new one (`newOwner`), never both.
export const createAgencySchema = agencyFieldsSchema
  .partial()
  .extend({ name: agencyFieldsSchema.shape.name, newOwner: newOwnerSchema.optional() })
  .refine(datesInOrder, orderError)
  .refine((v) => !(v.ownerUserId && v.newOwner), { message: "Pick an existing owner or create a new one, not both", path: ["newOwner"] });

// Body of PATCH /api/agencies/[id]: any of the fields plus the status. Nothing to change is an error.
export const updateAgencySchema = agencyFieldsSchema
  .partial()
  .extend({ status: z.enum(AGENCY_STATUSES, { error: "Unknown status" }).optional() })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" })
  .refine(datesInOrder, orderError);

export type CreateAgencyInput = z.input<typeof createAgencySchema>;
export type UpdateAgencyInput = z.input<typeof updateAgencySchema>;
