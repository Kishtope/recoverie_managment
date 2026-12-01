import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { createAgency, updateAgency } from "../api";
import type { CreateAgencyInput, UpdateAgencyInput } from "../schemas";

// Refreshes everything an agency change can affect: the lists, that agency's page, the Overview, the owner picker and the Team form's agency list.
const useRefreshAgencies = () => {
  const queryClient = useQueryClient();
  return (id?: string) => {
    queryClient.invalidateQueries({ queryKey: ["get-agencies"] });
    if (id) queryClient.invalidateQueries({ queryKey: ["get-agency", id] });
    queryClient.invalidateQueries({ queryKey: ["get-agency-dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["get-agency-owner-options"] });
    queryClient.invalidateQueries({ queryKey: ["get-team-options"] });
    queryClient.invalidateQueries({ queryKey: ["get-users"] });
  };
};

// Creates an agency, then refreshes the lists.
export const useCreateAgency = () => {
  const refresh = useRefreshAgencies();
  return useMutation({
    mutationFn: (body: CreateAgencyInput) => createAgency(body),
    mutationKey: ["create-agency"],
    onSuccess: (agency) => {
      refresh(agency.id);
      toast.add({ title: "Agency created", description: agency.name, type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't create agency", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Edits an agency or switches it Active / Inactive, then refreshes the lists and that agency's page.
// `agencyName` rides along in the variables only to name the agency in the toast.
export const useUpdateAgency = () => {
  const refresh = useRefreshAgencies();
  return useMutation({
    mutationFn: ({ agencyName: _agencyName, ...body }: UpdateAgencyInput & { id: string; agencyName: string }) => updateAgency(body),
    mutationKey: ["update-agency"],
    onSuccess: (_agency, vars) => {
      refresh(vars.id);
      const title = vars.status === "INACTIVE" ? "Agency deactivated" : vars.status === "ACTIVE" ? "Agency activated" : "Agency updated";
      toast.add({ title, description: vars.agencyName, type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't update agency", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
