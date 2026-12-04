import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { setPassword } from "../api";

// Sets the first-login password, then refreshes the signed-in user so the gate sees the flag cleared; navigation is left to the form.
export const useSetPassword = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: setPassword,
    mutationKey: ["set-password"],
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["get-me"] });
      toast.add({ title: "Password set", description: "You can now use the app.", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't set password", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
