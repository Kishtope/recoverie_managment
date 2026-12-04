import { describe, expect, it } from "bun:test";
import { primaryCustomerId, toLmsCustomer } from "./map-customer";

describe("primaryCustomerId", () => {
  it("picks the Primary borrower", () => {
    const loan = { lstCoBorrowers: [{ CustomerId: 2, OrderTypeId: "Secondary" }, { CustomerId: 33593, OrderTypeId: "Primary" }] };
    expect(primaryCustomerId(loan)).toBe(33593);
  });
  it("falls back to the first borrower, or null when none", () => {
    expect(primaryCustomerId({ lstCoBorrowers: [{ CustomerId: 7 }] })).toBe(7);
    expect(primaryCustomerId({ lstCoBorrowers: [] })).toBeNull();
    expect(primaryCustomerId(null)).toBeNull();
  });
});

describe("toLmsCustomer", () => {
  it("turns numeric mobiles into 10-digit strings and joins the name", () => {
    const c = toLmsCustomer({ CustomerId: 33593, FirstName: "SAHIL", MiddleName: "", LastName: "DHEEMAR", ContactNumber: 9399801837, AlternateMobileNo: 7745978163, Email: "a@b.com", DOB: "2008-01-01T00:00:00", PrimaryArea: "Jabalpur", PrimaryTown: "Jabalpur", PrimaryPostcode: "483440" });
    expect(c).toMatchObject({ customerId: 33593, name: "SAHIL DHEEMAR", mobile: "9399801837", altMobile: "7745978163", email: "a@b.com", dob: "2008-01-01" });
    expect(c.place).toBe("Jabalpur · Jabalpur · 483440");
  });
  it("returns null for missing or invalid numbers", () => {
    const c = toLmsCustomer({ CustomerId: 1, FirstName: "A", ContactNumber: 123, AlternateMobileNo: "" });
    expect(c.mobile).toBeNull();
    expect(c.altMobile).toBeNull();
  });
});
