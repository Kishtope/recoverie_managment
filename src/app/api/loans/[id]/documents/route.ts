import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { loanScopeWhere, requireUser } from "@/lib/auth";
import { canDeleteDocument, cleanFileName, documentProblem, fileExtension, MAX_DOCUMENTS_PER_LOAN } from "@/lib/document-types";
import { prisma } from "@/lib/prisma";
import { deleteStoredFile, saveFile } from "@/lib/storage";
import type { DocumentItem } from "@/features/documents/types";

// Lists the documents attached to a case, newest first. Anyone who can see the case can see its documents.
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const loan = await prisma.loan.findFirst({ where: { AND: [{ id }, loanScopeWhere(auth.user)] }, select: { id: true } });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });

  const rows = await prisma.loanDocument.findMany({ where: { loanId: id }, orderBy: { createdAt: "desc" } });
  const people = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.uploadedById))] } }, select: { id: true, name: true } });
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const items: DocumentItem[] = rows.map((r) => ({
    id: r.id,
    fileName: r.fileName,
    mimeType: r.mimeType,
    size: r.size,
    createdAt: r.createdAt.toISOString(),
    uploadedBy: nameOf.get(r.uploadedById) ?? null,
    canDelete: canDeleteDocument(auth.user, r.uploadedById),
  }));
  return NextResponse.json({ items });
};

// Attaches a file to a case (multipart field "file"): PDF, JPG, PNG, WEBP or DOCX up to 10 MB, at most 30 per case. The bytes go to the private
// uploads folder; the row records who added it. Anyone who can see the case can add to it.
export const POST = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;

  const loan = await prisma.loan.findFirst({ where: { AND: [{ id }, loanScopeWhere(auth.user)] }, select: { id: true } });
  if (!loan) return NextResponse.json({ error: "Case not found" }, { status: 404 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to upload" }, { status: 400 });
  const problem = documentProblem(file.name, file.type, file.size);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  if ((await prisma.loanDocument.count({ where: { loanId: id } })) >= MAX_DOCUMENTS_PER_LOAN) {
    return NextResponse.json({ error: `A case can hold at most ${MAX_DOCUMENTS_PER_LOAN} documents` }, { status: 409 });
  }

  const fileName = cleanFileName(file.name);
  const storageKey = `${id}/${randomUUID()}.${fileExtension(fileName)}`;
  await saveFile(storageKey, Buffer.from(await file.arrayBuffer()));
  try {
    const created = await prisma.loanDocument.create({ data: { loanId: id, fileName, mimeType: file.type, size: file.size, storageKey, uploadedById: auth.user.id } });
    await logAudit(auth.user.id, "document.upload", "Loan", id, { documentId: created.id, fileName, size: file.size });
    return NextResponse.json({ id: created.id }, { status: 201 });
  } catch (error) {
    // The row failed after the file was written: remove the orphan file so nothing is left behind.
    await deleteStoredFile(storageKey);
    throw error;
  }
};
