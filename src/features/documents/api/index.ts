import { api } from "@/lib/axios";
import { fetchFile } from "@/lib/download-file";
import type { DocumentItem } from "../types";

// Fetches the documents attached to a case.
export const getDocuments = async (loanId: string) => {
  const { data } = await api.get<{ items: DocumentItem[] }>(`/loans/${loanId}/documents`);
  return data.items;
};

// Uploads one file to a case (multipart field "file"; axios sets the boundary itself).
export const uploadDocument = async ({ loanId, file }: { loanId: string; file: File }) => {
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post<{ id: string }>(`/loans/${loanId}/documents`, form);
  return data;
};

// Deletes a document.
export const deleteDocument = async ({ id }: { id: string; loanId: string; fileName: string }) => {
  const { data } = await api.delete<{ ok: true }>(`/documents/${id}`);
  return data;
};

// Downloads a document as a blob; the saved name is the one the document was uploaded with.
export const downloadDocument = ({ id, fileName }: { id: string; fileName: string }) => fetchFile(`/documents/${id}`, {}, fileName);
