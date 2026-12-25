import { createContext, use } from "react";
import type { DocumentSummary } from "@/api/types";

interface UploadDialog {
  open: (target?: DocumentSummary) => void;
}

export const UploadContext = createContext<UploadDialog | null>(null);

export function useUploadDialog() {
  const dialog = use(UploadContext);
  if (!dialog) throw new Error("useUploadDialog needs an UploadProvider");
  return dialog;
}
