import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { deleteStoredFile, readStoredFile, saveFile } from "./storage";

const dir = mkdtempSync(path.join(tmpdir(), "uploads-test-"));
process.env.UPLOADS_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("a saved file reads back and can be deleted (twice is fine)", async () => {
  await saveFile("loan1/a.pdf", Buffer.from("hello"));
  expect((await readStoredFile("loan1/a.pdf")).toString()).toBe("hello");
  await deleteStoredFile("loan1/a.pdf");
  await deleteStoredFile("loan1/a.pdf");
  await expect(readStoredFile("loan1/a.pdf")).rejects.toThrow();
});

test("a key that climbs out of the uploads folder is refused", async () => {
  await expect(saveFile("../escape.txt", Buffer.from("x"))).rejects.toThrow("Invalid storage key");
  await expect(readStoredFile("../../etc/passwd")).rejects.toThrow("Invalid storage key");
});
