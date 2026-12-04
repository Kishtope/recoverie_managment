import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { fieldVisitScopeWhere, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deleteStoredFile, readStoredFile, saveFile } from "@/lib/storage";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
// Only these image types are accepted; the extension and the response type come from here, never from the uploaded file name.
const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const TYPE_BY_EXT = Object.fromEntries(Object.entries(PHOTO_TYPES).map(([type, ext]) => [ext, type]));

// Serves a visit's photo to anyone who can see the visit. Sent with nosniff so an uploaded file can never run in the app's origin.
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["ADMIN", "MANAGER", "AGENCY_OWNER", "FIELD_AGENT"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const visit = await prisma.fieldVisit.findFirst({ where: { AND: [{ id }, fieldVisitScopeWhere(auth.user)] }, select: { photoKey: true } });
  if (!visit?.photoKey) return NextResponse.json({ error: "No photo" }, { status: 404 });
  const bytes = await readStoredFile(visit.photoKey).catch(() => null);
  if (!bytes) return NextResponse.json({ error: "The file is missing from storage" }, { status: 404 });
  const ext = visit.photoKey.split(".").pop() ?? "";
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": TYPE_BY_EXT[ext] ?? "application/octet-stream", "Content-Length": String(bytes.length), "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
  });
};

// Attaches (or replaces) the visit's photo (multipart field "file": JPG, PNG or WEBP up to 5 MB). Only the visit's field agent, while the visit is not cancelled.
export const POST = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const auth = await requireUser(["FIELD_AGENT"]);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const visit = await prisma.fieldVisit.findFirst({ where: { id, fieldAgentId: auth.user.id, status: { not: "CANCELLED" } }, select: { photoKey: true } });
  if (!visit) return NextResponse.json({ error: "Visit not found" }, { status: 404 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a photo to upload" }, { status: 400 });
  const ext = PHOTO_TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "The photo must be a JPG, PNG or WEBP image" }, { status: 400 });
  if (file.size > MAX_PHOTO_BYTES) return NextResponse.json({ error: "The photo must be 5 MB or smaller" }, { status: 400 });

  const photoKey = `field-visits/${id}/${randomUUID()}.${ext}`;
  await saveFile(photoKey, Buffer.from(await file.arrayBuffer()));
  try {
    await prisma.fieldVisit.update({ where: { id }, data: { photoKey } });
  } catch (error) {
    await deleteStoredFile(photoKey);
    throw error;
  }
  if (visit.photoKey) await deleteStoredFile(visit.photoKey);
  return NextResponse.json({ ok: true }, { status: 201 });
};
