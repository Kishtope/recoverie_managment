import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { createMessageTemplate, deleteMessageTemplate, sendMessage, updateMessageTemplate } from "../api";
import type { UpdateMessageTemplateInput } from "../schemas";

// Both the Admin list and the callers' picker read the templates, so every change refreshes both.
const useRefreshTemplates = () => {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["get-message-templates"] });
    queryClient.invalidateQueries({ queryKey: ["get-active-message-templates"] });
  };
};

// Adds a template, then refreshes the lists.
export const useCreateMessageTemplate = () => {
  const refresh = useRefreshTemplates();
  return useMutation({
    mutationFn: createMessageTemplate,
    mutationKey: ["create-message-template"],
    onSuccess: () => {
      refresh();
      toast.add({ title: "Template added", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't add template", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Edits a template or switches it active / inactive, then refreshes the lists. A call that sends only `active` gets the activate / deactivate toast.
export const useUpdateMessageTemplate = () => {
  const refresh = useRefreshTemplates();
  return useMutation({
    mutationFn: (vars: UpdateMessageTemplateInput & { id: string }) => updateMessageTemplate(vars),
    mutationKey: ["update-message-template"],
    onSuccess: (_template, vars) => {
      refresh();
      const onlyActive = vars.active !== undefined && Object.keys(vars).filter((k) => k !== "id").length === 1;
      toast.add({ title: onlyActive ? (vars.active ? "Template activated" : "Template deactivated") : "Template updated", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't update template", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Deletes a template, then refreshes the lists. Messages already sent keep their text.
export const useDeleteMessageTemplate = () => {
  const refresh = useRefreshTemplates();
  return useMutation({
    mutationFn: deleteMessageTemplate,
    mutationKey: ["delete-message-template"],
    onSuccess: () => {
      refresh();
      toast.add({ title: "Template deleted", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't delete template", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Logs a WhatsApp message on a case, then refreshes the case so it shows in the activity timeline. The component opens the returned link.
export const useSendMessage = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendMessage,
    mutationKey: ["send-message"],
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-loan", vars.loanId] });
      toast.add({ title: "Message ready", description: "WhatsApp is opening with the message.", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't send message", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
