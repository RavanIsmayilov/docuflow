import { useMemo, useState, type ReactNode } from "react";
import type { DocumentSummary } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { canProcess } from "@/lib/access";
import { documentTitle } from "@/lib/format";
import { Dialog } from "@/ui/Dialog";
import { UploadContext } from "./uploadContext";
import { UploadForm } from "./UploadForm";
import { useWindowDrop } from "./useWindowDrop";

interface Request {
  key: number;
  target: DocumentSummary | undefined;
  files: File[];
}

export function UploadProvider({ children }: { children: ReactNode }) {
  const { role } = useWorkspace();
  const [visible, setVisible] = useState(false);
  const [request, setRequest] = useState<Request>({ key: 0, target: undefined, files: [] });

  function show(target?: DocumentSummary, files: File[] = []) {
    setRequest(({ key }) => ({ key: key + 1, target, files }));
    setVisible(true);
  }

  useWindowDrop(canProcess(role) && !visible, (files) => show(undefined, files));
  const context = useMemo(() => ({ open: (target?: DocumentSummary) => show(target) }), []);
  const { key, target, files } = request;

  return (
    <UploadContext value={context}>
      {children}
      <Dialog
        title={target ? `New version of ${documentTitle(target.filename)}` : "Add documents"}
        open={visible}
        onOpenChange={setVisible}
      >
        <UploadForm key={key} target={target} initialFiles={files} onClose={() => setVisible(false)} />
      </Dialog>
    </UploadContext>
  );
}
