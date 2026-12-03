import { useQuery } from "@tanstack/react-query";
import { getActiveMessageTemplates, getMessageTemplates, previewMessage } from "../api";

// Every template for the Admin list.
export const useGetMessageTemplates = () => useQuery({ queryFn: getMessageTemplates, queryKey: ["get-message-templates"] });

// The active templates a caller picks from; they rarely change, so they stay fresh for a minute.
export const useGetActiveMessageTemplates = (enabled = true) =>
  useQuery({ queryFn: getActiveMessageTemplates, queryKey: ["get-active-message-templates"], staleTime: 60_000, enabled });

// The chosen template filled in for this case. Runs only once a template is picked; always refetched so the figures are current.
export const usePreviewMessage = (loanId: string, templateId: string | null) =>
  useQuery({
    queryFn: () => previewMessage({ loanId, templateId: templateId as string }),
    queryKey: ["preview-message", loanId, templateId],
    enabled: !!templateId,
    staleTime: 0,
    gcTime: 0,
  });
