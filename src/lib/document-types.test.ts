import { expect, test } from "bun:test";
import { canDeleteDocument, cleanFileName, documentProblem, MAX_DOCUMENT_BYTES } from "./document-types";

test("only allowed types whose MIME matches the extension, within the size limit, are accepted", () => {
  expect(documentProblem("id.pdf", "application/pdf", 1000)).toBeNull();
  expect(documentProblem("photo.JPG", "image/jpeg", 1000)).toBeNull();
  expect(documentProblem("run.exe", "application/octet-stream", 1000)).toMatch(/PDF, JPG/);
  expect(documentProblem("page.html", "text/html", 1000)).toMatch(/PDF, JPG/);
  expect(documentProblem("fake.pdf", "image/png", 1000)).toMatch(/doesn't match/);
  expect(documentProblem("empty.pdf", "application/pdf", 0)).toMatch(/empty/);
  expect(documentProblem("big.pdf", "application/pdf", MAX_DOCUMENT_BYTES + 1)).toMatch(/larger/);
  expect(documentProblem("noext", "application/pdf", 10)).toMatch(/PDF, JPG/);
});

test("file names are stripped of folders and unsafe characters and kept short with their extension", () => {
  expect(cleanFileName("..\..\secret/evil.pdf")).toBe("evil.pdf");
  expect(cleanFileName('a"b<c>.pdf')).toBe("a_b_c_.pdf");
  const long = cleanFileName(`${"x".repeat(300)}.pdf`);
  expect(long.length).toBe(150);
  expect(long.endsWith(".pdf")).toBe(true);
});

test("Admin and Manager can delete any document; others only their own uploads", () => {
  expect(canDeleteDocument({ id: "a", role: "ADMIN" }, "z")).toBe(true);
  expect(canDeleteDocument({ id: "m", role: "MANAGER" }, "z")).toBe(true);
  expect(canDeleteDocument({ id: "u", role: "AGENT" }, "u")).toBe(true);
  expect(canDeleteDocument({ id: "u", role: "AGENT" }, "z")).toBe(false);
});
