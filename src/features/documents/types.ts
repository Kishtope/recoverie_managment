// One file attached to a case, as the API returns it (never the storage path).
export type DocumentItem = {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  uploadedBy: string | null; // the uploader's name
  canDelete: boolean; // Admin / Manager, or the person who uploaded it
};
