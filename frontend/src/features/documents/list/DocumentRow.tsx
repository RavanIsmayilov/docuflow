import { Link } from "@tanstack/react-router";
import clsx from "clsx";
import { isActive } from "@/api/queries";
import type { DocumentSummary } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { documentTitle, versionSummary } from "@/lib/format";
import { StatusText } from "@/ui/StatusText";

interface DocumentRowProps {
  document: DocumentSummary;
  selected: boolean;
}

export function DocumentRow({ document, selected }: DocumentRowProps) {
  const { id: workspaceId } = useWorkspace();
  const { id: documentId, filename, version } = document;
  const needsAttention = isActive(version.status) || version.status === "failed" || version.status === "dead-lettered";
  return (
    <Link
      to="/$workspaceId/documents/$documentId"
      params={{ workspaceId, documentId }}
      title={filename}
      className={clsx(
        "block rounded-[10px] px-3.5 py-2.5 transition-colors",
        selected ? "lg:bg-sheet lg:shadow-card" : "hover:bg-sheet/70",
      )}
    >
      <span className="block truncate leading-snug font-semibold">{documentTitle(filename)}</span>
      <span className="block truncate text-sm text-muted">
        {versionSummary(version)}
        {needsAttention && (
          <>
            {", "}
            <StatusText status={version.status} />
          </>
        )}
      </span>
    </Link>
  );
}
