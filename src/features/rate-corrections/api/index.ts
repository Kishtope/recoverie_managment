import { api } from "@/lib/axios";
import type { RateCorrectionInput } from "../schemas";
import type { RateCorrectionsResponse, RateLoan } from "../types";

// Fetches a loan's current ROI and EMI (Admin).
export const getRateLoan = async (loanId: string) => {
  const { data } = await api.get<{ loan: RateLoan }>(`/loans/${loanId}/rate-correction`);
  return data.loan;
};

// Corrects a loan's ROI and / or EMI with a reason (Admin); `loanId` is the path, the rest is the body.
export const correctRate = async ({ loanId, ...body }: RateCorrectionInput & { loanId: string }) => {
  const { data } = await api.post<{ ok: true; changed: number }>(`/loans/${loanId}/rate-correction`, body);
  return data;
};

// Fetches a page of the correction history (Admin).
export const getRateCorrections = async ({ page, pageSize }: { page: number; pageSize: number }) => {
  const { data } = await api.get<RateCorrectionsResponse>("/rate-corrections", { params: { page, pageSize } });
  return data;
};
