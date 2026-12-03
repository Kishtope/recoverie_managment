import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { loanScopeWhere, requireUser } from "@/lib/auth";
import { canDeleteDocument } from "@/lib/document-types";
import { prisma } from "@/lib/prisma";
import { deleteStoredFile, readStoredFile } from "@/lib/storage";

// Finds a document the caller may reach: it must belong to a case inside their scope. A document outside it is a 404 so its existence is not leaked.
const findDocument = (id: string, user: Parameters<typeof loanScopeWhere>[0]) =>
  prisma.loanDocument.findFirst({ where: { id, loan: loanScopeWhere(user) } });

// Downloads a document. Always sent as an attachment with nosniff so an uploaded file can never run in the app's origin.
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const doc = await findDocument(id, auth.user);
  if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
  const bytes = await readStoredFile(doc.storageKey).catch(() => null);
  if (!bytes) return NextResponse.json({ error: "The file is missing from storage" }, { status: 404 });

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
};

// Deletes a document and its file. Admin and Manager can delete any; others only their own uploads.
export const DELETE = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const doc = await findDocument(id, auth.user);
  if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
  if (!canDeleteDocument(auth.user, doc.uploadedById)) return NextResponse.json({ error: "You can only delete documents you uploaded" }, { status: 403 });

  await prisma.loanDocument.delete({ where: { id } });
  await deleteStoredFile(doc.storageKey);
  await logAudit(auth.user.id, "document.delete", "Loan", doc.loanId, { documentId: id, fileName: doc.fileName });
  return NextResponse.json({ ok: true });
};
