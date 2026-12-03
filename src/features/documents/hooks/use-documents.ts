import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { saveBlob } from "@/lib/download-file";
import { getErrorMessage } from "@/lib/get-error-message";
import { deleteDocument, downloadDocument, getDocuments, uploadDocument } from "../api";

// The documents attached to one case.
export const useGetDocuments = (loanId: string) => useQuery({ queryFn: () => getDocuments(loanId), queryKey: ["get-documents", loanId] });

// Uploads a file to a case, then refreshes the list.
export const useUploadDocument = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: uploadDocument,
    mutationKey: ["upload-document"],
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-documents", vars.loanId] });
      toast.add({ title: "Document uploaded", description: vars.file.name, type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't upload document", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Deletes a document, then refreshes the list. `loanId` and `fileName` ride along in the variables only to refresh the right list and name the file in the toast.
export const useDeleteDocument = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteDocument,
    mutationKey: ["delete-document"],
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["get-documents", vars.loanId] });
      toast.add({ title: "Document deleted", description: vars.fileName, type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't delete document", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};

// Downloads a document: fetches the file, then saves it.
export const useDownloadDocument = () =>
  useMutation({
    mutationFn: downloadDocument,
    mutationKey: ["download-document"],
    onSuccess: ({ blob, name }) => saveBlob(blob, name),
    onError: (error) => {
      toast.add({ title: "Couldn't download document", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
