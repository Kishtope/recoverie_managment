import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { createBroadcast, getBroadcast, getBroadcasts, previewBroadcast, sendBroadcast } from "../api";
import type { BroadcastRecipientStatus } from "../types";

// Paged broadcasts; keeps the previous page visible while the next one loads. `refetchInterval` polls while one is being sent.
export const useGetBroadcasts = (page: number, pageSize: number, options?: { refetchInterval?: number | false }) =>
  useQuery({ queryFn: () => getBroadcasts({ page, pageSize }), queryKey: ["get-broadcasts", page, pageSize], placeholderData: keepPreviousData, refetchInterval: options?.refetchInterval });

// One broadcast with a page of its recipients; runs only while the detail dialog is open on one.
export const useGetBroadcast = (id: string | null, page: number, pageSize: number, status?: BroadcastRecipientStatus) =>
  useQuery({
    queryFn: () => getBroadcast({ id: id as string, page, pageSize, status }),
    queryKey: ["get-broadcast", id, page, pageSize, status],
    placeholderData: keepPreviousData,
    enabled: !!id,
  });

// Counts who a broadcast would reach. A mutation (not a query) because it runs when the Admin asks, on the form's current values; the component shows the result.
export const usePreviewBroadcast = () =>
  useMutation({
    mutationFn: previewBroadcast,
    mutationKey: ["preview-broadcast"],
    onError: (error) => {
      toast.add({ title: "Couldn't check the audience", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });

// Saves a broadcast as a draft, then refreshes the list.
export const useCreateBroadcast = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createBroadcast,
    mutationKey: ["create-broadcast"],
    onSuccess: (broadcast) => {
      queryClient.invalidateQueries({ queryKey: ["get-broadcasts"] });
      toast.add({ title: "Broadcast saved", description: `${broadcast.total} ready to send${broadcast.skipped ? `, ${broadcast.skipped} skipped` : ""}.`, type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't save broadcast", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Sends a draft (or retries the failed recipients), then refreshes the list and the open detail. `name` rides along in the variables only for the toast.
export const useSendBroadcast = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendBroadcast,
    mutationKey: ["send-broadcast"],
    onSuccess: (result, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-broadcasts"] });
      queryClient.invalidateQueries({ queryKey: ["get-broadcast", vars.id] });
      toast.add({
        title: result.status === "DONE" ? "Broadcast sent" : "Nothing could be sent",
        description: `${vars.name}: ${result.sent} sent${result.failed ? `, ${result.failed} failed` : ""}.`,
        type: result.status === "DONE" && result.failed === 0 ? "success" : "error",
      });
    },
    onError: (error, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-broadcasts"] });
      toast.add({ title: "Couldn't send broadcast", description: `${vars.name}: ${getErrorMessage(error, "Please try again.")}`, type: "error" });
    },
  });
};
