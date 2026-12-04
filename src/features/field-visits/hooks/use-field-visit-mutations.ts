import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { assignFieldVisit, cancelFieldVisit, checkInFieldVisit, createFieldVisit, recordFieldVisitOutcome, uploadFieldVisitPhoto } from "../api";

// Refreshes everything a visit change can touch: the visit lists, and (when the case changed) the case page, case lists and the agent dashboard.
const useRefreshVisits = () => {
  const queryClient = useQueryClient();
  return (loanId?: string) => {
    queryClient.invalidateQueries({ queryKey: ["get-field-visits"] });
    if (loanId) queryClient.invalidateQueries({ queryKey: ["get-loan", loanId] });
    queryClient.invalidateQueries({ queryKey: ["get-loans"] });
  };
};

// Sends a case to the field. A case that already has an active visit is reported as such rather than duplicated.
export const useCreateFieldVisit = () => {
  const refresh = useRefreshVisits();
  return useMutation({
    mutationFn: createFieldVisit,
    mutationKey: ["create-field-visit"],
    onSuccess: ({ visit, created }) => {
      refresh(visit.loanId);
      toast.add(created ? { title: "Sent to the field", description: visit.customerName, type: "success" } : { title: "Already in the field queue", description: visit.customerName, type: "info" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't send to the field", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Gives a visit to a field agent, or takes it back. `customerName` rides along in the variables only to name the case in the toast.
export const useAssignFieldVisit = () => {
  const refresh = useRefreshVisits();
  return useMutation({
    mutationFn: ({ id, fieldAgentId, dueOn }: { id: string; fieldAgentId: string | null; dueOn?: string; customerName: string }) => assignFieldVisit({ id, fieldAgentId, dueOn }),
    mutationKey: ["assign-field-visit"],
    onSuccess: (visit, vars) => {
      refresh();
      toast.add({ title: vars.fieldAgentId ? `Assigned to ${visit.fieldAgent?.name ?? "the field agent"}` : "Assignment removed", description: vars.customerName, type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't assign the visit", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Cancels a visit. `customerName` rides along in the variables only to name the case in the toast.
export const useCancelFieldVisit = () => {
  const refresh = useRefreshVisits();
  return useMutation({
    mutationFn: ({ id }: { id: string; customerName: string }) => cancelFieldVisit({ id }),
    mutationKey: ["cancel-field-visit"],
    onSuccess: (visit, vars) => {
      refresh(visit.loanId);
      toast.add({ title: "Visit cancelled", description: vars.customerName, type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't cancel the visit", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Checks the field agent in. `customerName` rides along in the variables only to name the case in the toast.
export const useCheckInFieldVisit = () => {
  const refresh = useRefreshVisits();
  return useMutation({
    mutationFn: ({ id, lat, lng }: { id: string; lat?: number; lng?: number; customerName: string }) => checkInFieldVisit({ id, lat, lng }),
    mutationKey: ["check-in-field-visit"],
    onSuccess: (_visit, vars) => {
      refresh();
      toast.add({ title: "Checked in", description: vars.customerName, type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't check in", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Records a visit's outcome, then uploads the optional photo. A photo that fails to upload does not undo the outcome: the visit is saved and the toast says so.
export const useRecordFieldVisitOutcome = () => {
  const refresh = useRefreshVisits();
  return useMutation({
    mutationFn: async ({ id, outcome, photo }: Parameters<typeof recordFieldVisitOutcome>[0] & { photo?: File | null }) => {
      const visit = await recordFieldVisitOutcome({ id, outcome });
      const photoFailed = photo ? await uploadFieldVisitPhoto({ id, file: photo }).then(() => false, () => true) : false;
      return { visit, photoFailed };
    },
    mutationKey: ["record-field-visit-outcome"],
    onSuccess: ({ visit, photoFailed }) => {
      refresh(visit.loanId);
      toast.add({
        title: visit.receiptNo ? `Visit saved - receipt ${visit.receiptNo}` : "Visit saved",
        description: photoFailed ? "The photo could not be uploaded." : visit.customerName,
        type: photoFailed ? "warning" : "success",
      });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't save the visit", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
