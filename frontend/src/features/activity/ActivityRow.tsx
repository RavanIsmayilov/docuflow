import { Link } from "@tanstack/react-router";
import type { AuditEntry } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { formatDateTime } from "@/lib/format";

const ACTIONS: Record<string, string> = {
  "document.uploaded": "added a document",
  "document.downloaded": "downloaded a document",
  "document.deleted": "deleted a document",
  "document.restored": "brought back a document",
  "document.purged": "removed a document for good",
  "document.tags_updated": "changed the tags of a document",
  "version.created": "added a new version",
  "version.restored": "restored an older version",
  "job.created": "started processing",
  "job.cancelled": "stopped processing",
  "job.retried": "tried processing again",
  "pipeline.created": "created a pipeline",
  "pipeline.updated": "changed a pipeline",
  "pipeline.disabled": "turned off a pipeline",
  "membership.updated": "changed who has access",
  "membership.removed": "removed someone",
  "workspace.created": "created this workspace",
  "workspace.seeded": "filled this workspace with sample data",
  "workspace.updated": "renamed this workspace",
};

interface ActivityRowProps {
  entry: AuditEntry;
  actor: string | undefined;
}

export function ActivityRow({ entry, actor }: ActivityRowProps) {
  const { id: workspaceId } = useWorkspace();
  const { action, entity_type, entity_id, timestamp } = entry;
  const linked = entity_type === "document" && action !== "document.purged";
  return (
    <li className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-3">
      <span className="min-w-0 wrap-anywhere">
        <span className="font-semibold">{actor ?? "DocuFlow"}</span> {ACTIONS[action] ?? action}
        {linked && (
          <>
            {". "}
            <Link
              to="/$workspaceId/documents/$documentId"
              params={{ workspaceId, documentId: entity_id }}
              className="font-semibold text-action hover:underline"
            >
              Open
            </Link>
          </>
        )}
      </span>
      <time dateTime={timestamp} className="text-muted">
        {formatDateTime(timestamp)}
      </time>
    </li>
  );
}
