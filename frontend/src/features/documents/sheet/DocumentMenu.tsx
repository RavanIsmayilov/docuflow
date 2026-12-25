import { Ellipsis } from "lucide-react";
import type { DocumentSummary, DocumentVersion } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { useUploadDialog } from "@/features/upload/uploadContext";
import { canManage, canProcess } from "@/lib/access";
import { Menu, MenuDivider, MenuItem } from "@/ui/Menu";
import { useDeleteDocument, useDownload } from "../mutations";

interface DocumentMenuProps {
  document: DocumentSummary;
  version: DocumentVersion;
}

export function DocumentMenu({ document, version }: DocumentMenuProps) {
  const { role } = useWorkspace();
  const upload = useUploadDialog();
  const download = useDownload(document.id);
  const remove = useDeleteDocument();
  return (
    <Menu
      align="end"
      trigger={
        <button
          type="button"
          aria-label="Document actions"
          className="-mr-2 grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-paper hover:text-ink"
        >
          <Ellipsis aria-hidden className="size-5" />
        </button>
      }
    >
      <MenuItem onSelect={() => download.mutate(version)}>Download version {version.number}</MenuItem>
      {canProcess(role) && <MenuItem onSelect={() => upload.open(document)}>Add a new version…</MenuItem>}
      {canManage(role) && (
        <>
          <MenuDivider />
          <MenuItem danger onSelect={() => remove.mutate(document)}>
            Delete document
          </MenuItem>
        </>
      )}
    </Menu>
  );
}
