import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { pipelinesQuery } from "@/api/queries";
import type { DocumentSummary, DocumentVersion } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { canManage } from "@/lib/access";
import { formatDate, formatDateTime } from "@/lib/format";
import { Button } from "@/ui/Button";
import { useRestoreVersion } from "../mutations";
import type { VersionChoice } from "../useVersionChoice";
import { Panel } from "./Panel";

interface VersionsPanelProps {
  document: DocumentSummary;
  versions: DocumentVersion[];
  choice: VersionChoice;
}

export function VersionsPanel({ document, versions, choice }: VersionsPanelProps) {
  const { id: workspaceId, role } = useWorkspace();
  const { data: pipelines } = useQuery(pipelinesQuery(workspaceId));
  const restore = useRestoreVersion(document.id);
  const pipelineId = pipelines?.items.find(({ enabled }) => enabled)?.id;

  return (
    <Panel title="Versions">
      <ul>
        {versions.map((version) => (
          <li key={version.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
            <button
              type="button"
              aria-pressed={version.id === choice.shown.id}
              title={formatDateTime(version.created_at)}
              className="min-w-0 rounded-sm text-left hover:text-action"
              onClick={() => choice.choose({ version: version.current ? undefined : version.number })}
            >
              <span className={clsx("block", version.id === choice.shown.id && "font-semibold")}>
                Version {version.number}
              </span>
              <span className="block text-sm text-muted">{formatDate(version.created_at)}</span>
            </button>
            {version.current && <span className="text-muted">Current</span>}
            {!version.current && canManage(role) && (
              <Button
                variant="link"
                busy={restore.isPending}
                aria-label={`Restore version ${version.number}`}
                onClick={() =>
                  restore.mutate({ version, pipelineId }, { onSuccess: () => choice.choose({}) })
                }
              >
                Restore
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
