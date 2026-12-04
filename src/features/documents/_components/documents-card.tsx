"use client";

import { useRef } from "react";
import { LoadingView } from "@/components/entity-components/loading-view";
import { DownloadIcon, FileIcon, FileImageIcon, FileTextIcon, PaperclipIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { format } from "date-fns";
import { Attachment, AttachmentAction, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentGroup, AttachmentMedia, AttachmentTitle } from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { DOCUMENT_TYPES, fileExtension } from "@/lib/document-types";
import { getErrorMessage } from "@/lib/get-error-message";
import { cn } from "@/lib/utils";
import { useDeleteDocument, useDownloadDocument, useGetDocuments, useUploadDocument } from "../hooks/use-documents";
import type { DocumentItem } from "../types";

// File picker filter built from the accepted extensions.
const ACCEPT = Object.keys(DOCUMENT_TYPES).map((e) => `.${e}`).join(",");

// "1.2 MB" style size for a file.
const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// Icon for a document by its type: image, PDF / Word, or a plain file.
const DocIcon = ({ name }: { name: string }) => {
  const ext = fileExtension(name);
  if (["jpg", "jpeg", "png", "webp"].includes(ext)) return <FileImageIcon />;
  if (["pdf", "docx"].includes(ext)) return <FileTextIcon />;
  return <FileIcon />;
};

/**
 * @component DocumentsCard
 * @description The case's attachments: lists the uploaded documents (download, delete) and lets anyone who can see the case add one (PDF, JPG, PNG, WEBP or DOCX, up to 10 MB).
 * @param loanId The case the documents belong to.
 */
export const DocumentsCard = ({ loanId, className }: { loanId: string; className?: string }) => {
  const { data, isPending, isError, error } = useGetDocuments(loanId);
  const upload = useUploadDocument();
  const remove = useDeleteDocument();
  const download = useDownloadDocument();
  const inputRef = useRef<HTMLInputElement>(null);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be picked again after an error
    if (file) upload.mutate({ loanId, file });
  };

  return (
    <section aria-label="Documents" className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <PaperclipIcon className="size-4" />
          Documents
          {data && data.length > 0 && <span className="text-xs font-normal text-muted-foreground">({data.length})</span>}
        </h3>
        <input ref={inputRef} type="file" accept={ACCEPT} className="sr-only" onChange={onPick} aria-label="Choose a document to upload" />
        <Button size="sm" variant="outline" disabled={upload.isPending} onClick={() => inputRef.current?.click()}>
          {upload.isPending ? <Spinner data-icon="inline-start" /> : <UploadIcon data-icon="inline-start" />}
          {upload.isPending ? "Uploading…" : "Upload"}
        </Button>
      </div>

      {isPending ? (
        <LoadingView message="Loading documents…" className="py-4" />
      ) : isError ? (
        <p className="text-sm text-destructive">{getErrorMessage(error, "Couldn't load documents.")}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No documents yet. Upload an ID, a receipt or a letter for this case.</p>
      ) : (
        <AttachmentGroup className="flex-col items-stretch">
          {data.map((d: DocumentItem) => (
            <Attachment key={d.id} size="sm" className="w-full rounded-md">
              <AttachmentMedia>
                <DocIcon name={d.fileName} />
              </AttachmentMedia>
              <AttachmentContent>
                <AttachmentTitle>{d.fileName}</AttachmentTitle>
                <AttachmentDescription>
                  {formatSize(d.size)} · {format(new Date(d.createdAt), "dd MMM yyyy")}
                  {d.uploadedBy ? ` · ${d.uploadedBy}` : ""}
                </AttachmentDescription>
              </AttachmentContent>
              <AttachmentActions>
                <AttachmentAction className="rounded-sm" aria-label={`Download ${d.fileName}`} disabled={download.isPending && download.variables?.id === d.id} onClick={() => download.mutate({ id: d.id, fileName: d.fileName })}>
                  {download.isPending && download.variables?.id === d.id ? <Spinner /> : <DownloadIcon />}
                </AttachmentAction>
                {d.canDelete && (
                  <AttachmentAction className="rounded-sm" aria-label={`Delete ${d.fileName}`} disabled={remove.isPending && remove.variables?.id === d.id} onClick={() => remove.mutate({ id: d.id, loanId, fileName: d.fileName })}>
                    {remove.isPending && remove.variables?.id === d.id ? <Spinner /> : <Trash2Icon />}
                  </AttachmentAction>
                )}
              </AttachmentActions>
            </Attachment>
          ))}
        </AttachmentGroup>
      )}
    </section>
  );
};
