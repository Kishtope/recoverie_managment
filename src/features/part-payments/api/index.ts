import { api } from "@/lib/axios";
import type { CreatePartPaymentInput } from "../schemas";
import type { PartPaymentItem, PartPaymentListQuery, PartPaymentListResponse } from "../types";

// Records a part-payment plan on a case; `loanId` is the path, the rest is the body.
export const createPartPayment = async ({ loanId, ...body }: CreatePartPaymentInput & { loanId: string }) => {
  const { data } = await api.post<{ partPayment: PartPaymentItem }>(`/loans/${loanId}/part-payments`, body);
  return data.partPayment;
};

// Cancels an open plan. `loanId` only rides along so the hook can refresh that case.
export const cancelPartPayment = async ({ id }: { id: string; loanId: string }) => {
  const { data } = await api.patch<{ ok: true }>(`/part-payments/${id}`, { action: "cancel" });
  return data;
};

// Fetches one page of plans for the Follow-ups "Part payment" tab.
export const getPartPayments = async (query: PartPaymentListQuery) => {
  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ""));
  const { data } = await api.get<PartPaymentListResponse>("/part-payments", { params });
  return data;
};
