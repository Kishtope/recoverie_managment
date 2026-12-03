import { expect, test } from "bun:test";
import { fillTemplate, whatsappUrl } from "./message-template";

const values = { name: "Asha", amount: "₹3,442", agreementNo: "MFL1", dueDate: "21 Oct 2026", ptpDate: null };

test("fills every known placeholder, repeats included", () => {
  const r = fillTemplate("Hi {name}, {amount} is due on loan {agreementNo} since {dueDate}. {name}, please pay.", values);
  expect(r.text).toBe("Hi Asha, ₹3,442 is due on loan MFL1 since 21 Oct 2026. Asha, please pay.");
  expect(r.missing).toEqual([]);
});

test("a placeholder with no value is reported and left in the text", () => {
  const r = fillTemplate("Pay by {ptpDate}.", values);
  expect(r.missing).toEqual(["ptpDate"]);
  expect(r.text).toBe("Pay by {ptpDate}.");
});

test("unknown braces are untouched and not reported", () => {
  const r = fillTemplate("Code {abc} for {name}", values);
  expect(r.text).toBe("Code {abc} for Asha");
  expect(r.missing).toEqual([]);
});

test("whatsappUrl uses the last 10 digits with the 91 prefix and encodes the text", () => {
  expect(whatsappUrl("+91 98123-45621", "Hi & bye")).toBe("https://wa.me/919812345621?text=Hi%20%26%20bye");
  expect(whatsappUrl("12345", "x")).toBeNull();
  expect(whatsappUrl(null, "x")).toBeNull();
});
