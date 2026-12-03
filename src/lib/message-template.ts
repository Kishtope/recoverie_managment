// Placeholders an Admin can use in a message template, with what each one stands for (shown under the template form).
export const MESSAGE_PLACEHOLDERS = [
  { key: "name", label: "Customer name" },
  { key: "amount", label: "Total due now" },
  { key: "agreementNo", label: "Loan agreement number" },
  { key: "dueDate", label: "Oldest unpaid EMI date" },
  { key: "ptpDate", label: "Date the customer promised to pay" },
] as const;

export type PlaceholderKey = (typeof MESSAGE_PLACEHOLDERS)[number]["key"];

// Fills {name}, {amount}, {agreementNo}, {dueDate} and {ptpDate}. A known placeholder with no value on this case is listed in `missing` (so the caller is told rather than
// sending "by {ptpDate}"); a braced word that is not a placeholder is left exactly as written.
export const fillTemplate = (body: string, values: Partial<Record<PlaceholderKey, string | null | undefined>>) => {
  const known = new Set<string>(MESSAGE_PLACEHOLDERS.map((p) => p.key));
  const missing: PlaceholderKey[] = [];
  const text = body.replace(/\{(\w+)\}/g, (whole, key: string) => {
    if (!known.has(key)) return whole;
    const value = values[key as PlaceholderKey];
    if (value === null || value === undefined || value === "") {
      if (!missing.includes(key as PlaceholderKey)) missing.push(key as PlaceholderKey);
      return whole;
    }
    return value;
  });
  return { text, missing };
};

// Builds the click-to-chat WhatsApp link for an Indian mobile number (any formatting; the last 10 digits are used). Null when the number is not usable.
export const whatsappUrl = (mobile: string | null | undefined, text: string) => {
  const digits = (mobile ?? "").replace(/\D/g, "").slice(-10);
  return digits.length === 10 ? `https://wa.me/91${digits}?text=${encodeURIComponent(text)}` : null;
};
