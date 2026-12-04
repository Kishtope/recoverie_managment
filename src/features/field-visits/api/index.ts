import { api } from "@/lib/axios";
import type { CreateFieldVisitInput, FieldVisitOutcomeInput } from "../schemas";
import type { FieldAgentOption, FieldVisitItem, FieldVisitListQuery, FieldVisitListResponse } from "../types";

// Fetches one page of visits for a filter; an empty search is left out of the query.
export const getFieldVisits = async (query: FieldVisitListQuery) => {
  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ""));
  const { data } = await api.get<FieldVisitListResponse>("/field-visits", { params });
  return data;
};

// Fetches the active field agents the caller may assign visits to.
export const getFieldAgents = async () => {
  const { data } = await api.get<{ agents: FieldAgentOption[] }>("/users/field-agents");
  return data.agents;
};

// Sends a case to the field; `created` is false when the case already had an active visit (that one is returned).
export const createFieldVisit = async (body: CreateFieldVisitInput) => {
  const { data } = await api.post<{ visit: FieldVisitItem; created: boolean }>("/field-visits", body);
  return data;
};

// Gives a visit to a field agent (or takes it back with null), optionally moving its due day.
export const assignFieldVisit = async ({ id, fieldAgentId, dueOn }: { id: string; fieldAgentId: string | null; dueOn?: string }) => {
  const { data } = await api.patch<{ visit: FieldVisitItem }>(`/field-visits/${id}`, { action: "assign", fieldAgentId, dueOn });
  return data.visit;
};

// Cancels a visit that has not been finished.
export const cancelFieldVisit = async ({ id }: { id: string }) => {
  const { data } = await api.patch<{ visit: FieldVisitItem }>(`/field-visits/${id}`, { action: "cancel" });
  return data.visit;
};

// Checks the field agent in at the customer's address; the location is optional.
export const checkInFieldVisit = async ({ id, lat, lng }: { id: string; lat?: number; lng?: number }) => {
  const { data } = await api.patch<{ visit: FieldVisitItem }>(`/field-visits/${id}`, { action: "check-in", lat, lng });
  return data.visit;
};

// Records the outcome of a visit.
export const recordFieldVisitOutcome = async ({ id, outcome }: { id: string; outcome: FieldVisitOutcomeInput }) => {
  const { data } = await api.patch<{ visit: FieldVisitItem }>(`/field-visits/${id}`, { action: "outcome", outcome });
  return data.visit;
};

// Uploads the optional photo of a visit (JPG, PNG or WEBP up to 5 MB).
export const uploadFieldVisitPhoto = async ({ id, file }: { id: string; file: File }) => {
  const form = new FormData();
  form.append("file", file);
  await api.post(`/field-visits/${id}/photo`, form);
};
