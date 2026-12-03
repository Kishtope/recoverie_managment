import { useMutation } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/get-error-message";
import { changePassword } from "../api";

// Changes the signed-in user's password; the form resets itself through its per-call onSuccess.
export const useChangePassword = () =>
  useMutation({
    mutationFn: changePassword,
    mutationKey: ["change-password"],
    onSuccess: () => {
      toast.add({ title: "Password updated", description: "Use the new password next time you sign in.", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't change password", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
