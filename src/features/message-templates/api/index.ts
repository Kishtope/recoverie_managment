import { api } from "@/lib/axios";
import type { MessageTemplateInput, SendMessageInput, UpdateMessageTemplateInput } from "../schemas";
import type { ActiveMessageTemplate, MessagePreview, MessageTemplateItem, SendMessageResponse } from "../types";

// Fetches every template (Admin).
export const getMessageTemplates = async () => {
  const { data } = await api.get<{ items: MessageTemplateItem[] }>("/message-templates");
  return data.items;
};

// Fetches the active templates a caller can send.
export const getActiveMessageTemplates = async () => {
  const { data } = await api.get<{ items: ActiveMessageTemplate[] }>("/message-templates/active");
  return data.items;
};

// Creates a template (Admin).
export const createMessageTemplate = async (body: MessageTemplateInput) => {
  const { data } = await api.post<{ template: MessageTemplateItem }>("/message-templates", body);
  return data.template;
};

// Edits a template or switches it active / inactive (Admin); `id` is the path, the rest is the body.
export const updateMessageTemplate = async ({ id, ...body }: UpdateMessageTemplateInput & { id: string }) => {
  const { data } = await api.patch<{ template: MessageTemplateItem }>(`/message-templates/${id}`, body);
  return data.template;
};

// Deletes a template (Admin).
export const deleteMessageTemplate = async (id: string) => {
  const { data } = await api.delete<{ ok: true }>(`/message-templates/${id}`);
  return data;
};

// Fetches a template filled in for one case, without sending it.
export const previewMessage = async ({ loanId, templateId }: { loanId: string; templateId: string }) => {
  const { data } = await api.get<MessagePreview>(`/loans/${loanId}/messages`, { params: { templateId } });
  return data;
};

// Logs the message and returns the WhatsApp link to open.
export const sendMessage = async ({ loanId, ...body }: SendMessageInput & { loanId: string }) => {
  const { data } = await api.post<SendMessageResponse>(`/loans/${loanId}/messages`, body);
  return data;
};
