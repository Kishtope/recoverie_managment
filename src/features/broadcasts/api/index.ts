import { api } from "@/lib/axios";
import type { BroadcastInput, BroadcastPreviewInput } from "../schemas";
import type { BroadcastDetailResponse, BroadcastItem, BroadcastListResponse, BroadcastPreview, BroadcastRecipientStatus } from "../types";

// Fetches a page of broadcasts (Admin).
export const getBroadcasts = async ({ page, pageSize }: { page: number; pageSize: number }) => {
  const { data } = await api.get<BroadcastListResponse>("/broadcasts", { params: { page, pageSize } });
  return data;
};

// Fetches one broadcast with a page of its recipients, optionally only those with one status.
export const getBroadcast = async ({ id, page, pageSize, status }: { id: string; page: number; pageSize: number; status?: BroadcastRecipientStatus }) => {
  const { data } = await api.get<BroadcastDetailResponse>(`/broadcasts/${id}`, { params: { page, pageSize, status } });
  return data;
};

// Counts who a broadcast would reach, without saving anything.
export const previewBroadcast = async (body: BroadcastPreviewInput) => {
  const { data } = await api.post<BroadcastPreview>("/broadcasts/preview", body);
  return data;
};

// Saves a broadcast as a draft with its recipients.
export const createBroadcast = async (body: BroadcastInput) => {
  const { data } = await api.post<{ broadcast: BroadcastItem }>("/broadcasts", body);
  return data.broadcast;
};

// Sends a draft (or retries the failed recipients of a finished one); `name` rides along only for the toast.
export const sendBroadcast = async ({ id }: { id: string; name: string }) => {
  const { data } = await api.post<{ status: "DONE" | "FAILED"; sent: number; failed: number }>(`/broadcasts/${id}/send`);
  return data;
};
