import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

// Where uploaded case documents live on disk: UPLOADS_DIR, or ./storage/uploads next to the app. The folder is private; files are only served
// through the authenticated /api/documents/[id] route, never as static files.
const uploadsRoot = () => path.resolve(process.env.UPLOADS_DIR || path.join(process.cwd(), "storage", "uploads"));

// Resolves a storage key to a path inside the uploads folder; throws if the key tries to climb out of it (e.g. "../x").
const resolveKey = (key: string) => {
  const root = uploadsRoot();
  const full = path.resolve(root, key);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return full;
};

// Saves a file's bytes under `key` (creating folders as needed).
export const saveFile = async (key: string, bytes: Buffer) => {
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes);
};

// Reads a stored file's bytes.
export const readStoredFile = async (key: string) => readFile(resolveKey(key));

// Removes a stored file; a file that is already gone is not an error.
export const deleteStoredFile = async (key: string) => rm(resolveKey(key), { force: true });
