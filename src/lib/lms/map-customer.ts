import type { LmsCustomer } from "@/features/cases/types";
import { toDay } from "./map-loan";

type Raw = Record<string, unknown>;

// Text field, or null when the LMS sent nothing.
const text = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);

// The LMS sends mobile numbers as numbers (9399801837) or strings; returns the last 10 digits, or null when there is no usable number.
const mobile = (value: unknown) => {
  const digits = String(value ?? "").replace(/\D/g, "").slice(-10);
  return digits.length === 10 ? digits : null;
};

// The LMS customer id of the loan's primary borrower (falls back to the first borrower), or null when the loan lists none.
export const primaryCustomerId = (loan: unknown): number | null => {
  const list = loan && typeof loan === "object" ? (loan as Raw).lstCoBorrowers : null;
  if (!Array.isArray(list)) return null;
  const borrowers = list.filter((b): b is Raw => !!b && typeof b === "object" && typeof (b as Raw).CustomerId === "number");
  const pick = borrowers.find((b) => b.OrderTypeId === "Primary") ?? borrowers[0];
  return pick ? (pick.CustomerId as number) : null;
};

// Turns the raw LMS customer JSON into the trimmed shape the case page shows. Pure (no network) so it is easy to test.
export const toLmsCustomer = (input: unknown): LmsCustomer => {
  const r = (input ?? {}) as Raw;
  const name = [r.FirstName, r.MiddleName, r.LastName].map(text).filter(Boolean).join(" ");
  const place = [r.PrimaryArea, r.PrimaryTown, r.PrimaryPostcode].map(text).filter(Boolean).join(" · ");
  return {
    customerId: Number(r.CustomerId),
    name,
    fatherName: text(r.FatherName),
    mobile: mobile(r.ContactNumber),
    altMobile: mobile(r.AlternateMobileNo),
    email: text(r.Email),
    dob: toDay(r.DOB),
    address: text(r.PrimaryAddressLine1),
    place: place || null,
    maskedPan: text(r.MaskedPANCard),
    customerCode: text(r.UDF1),
    isDefaulter: r.IsDefaulter === true,
  };
};
