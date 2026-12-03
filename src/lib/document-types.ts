// Case documents the app accepts: extension -> the MIME type it must arrive with. Anything else is refused.
export const DOCUMENT_TYPES: Record<string, string[]> = {
  pdf: ["application/pdf"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  webp: ["image/webp"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
};

// Largest document accepted, and the most documents one case can hold.
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_LOAN = 30;

// The lower-case extension of a file name ("Aadhaar.PDF" -> "pdf"), or "" when it has none.
export const fileExtension = (name: string) => (name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "");

// Why a file can't be accepted, or null when it is fine: the extension must be allowed and the browser's MIME type must match it.
export const documentProblem = (name: string, mimeType: string, size: number): string | null => {
  const allowed = DOCUMENT_TYPES[fileExtension(name)];
  if (!allowed) return "Upload a PDF, JPG, PNG, WEBP or DOCX file";
  if (!allowed.includes(mimeType)) return "The file type doesn't match its extension";
  if (size <= 0) return "The file is empty";
  if (size > MAX_DOCUMENT_BYTES) return `The file is larger than ${MAX_DOCUMENT_BYTES / 1024 / 1024} MB`;
  return null;
};

// A file name that is safe to store and send back in a header: no folders or control characters, at most 150 characters, extension kept.
export const cleanFileName = (name: string) => {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base.replace(/[\u0000-\u001f"<>|?*:]/g, "_").trim() || "file";
  if (cleaned.length <= 150) return cleaned;
  const ext = fileExtension(cleaned);
  return cleaned.slice(0, 150 - (ext ? ext.length + 1 : 0)) + (ext ? `.${ext}` : "");
};

// Admin and Manager can delete any document; everyone else only the ones they uploaded.
export const canDeleteDocument = (user: { id: string; role: string }, uploadedById: string) => user.role === "ADMIN" || user.role === "MANAGER" || uploadedById === user.id;
