import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { isActive, pipelinesQuery } from "@/api/queries";
import type { ListedJob } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { useJobActions } from "@/features/documents/mutations";
import { canProcess } from "@/lib/access";
import { describeFailure } from "@/lib/failures";
import { documentTitle, formatDateTime, formatDuration, plural } from "@/lib/format";
import { Button } from "@/ui/Button";
import { StatusText } from "@/ui/StatusText";

function describe(job: ListedJob, pipeline: string | undefined) {
  const { version_number, attempts, started_at, completed_at, state, created_at } = job;
  const took = state === "completed" && started_at && completed_at;
  return [
    `Version ${version_number}`,
    pipeline,
    took ? formatDuration(Date.parse(completed_at) - Date.parse(started_at)) : null,
    attempts > 1 ? plural(attempts, "attempt") : null,
    formatDateTime(created_at),
  ]
    .filter(Boolean)
    .join(", ");
}

export function JobRow({ job }: { job: ListedJob }) {
  const { id: workspaceId, role } = useWorkspace();
  const { data } = useQuery(pipelinesQuery(workspaceId));
  const { retry, cancel } = useJobActions();
  const active = isActive(job.state);
  const failure = describeFailure(job.failure_code, job.failure_message);
  const pipeline = data?.items.find(({ id }) => id === job.pipeline_id)?.name;

  return (
    <li className="py-4">
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <Link
            to="/$workspaceId/documents/$documentId"
            params={{ workspaceId, documentId: job.document_id }}
            search={{ version: job.version_number }}
            className="block truncate rounded-sm font-semibold hover:text-action"
          >
            {documentTitle(job.filename)}
          </Link>
          <p className="text-sm text-muted">{describe(job, pipeline)}</p>
          {failure && <p className="mt-1 text-sm text-alarm">{failure}</p>}
        </div>
        <div className="shrink-0 text-right">
          <StatusText status={job.state} className="block" />
          {canProcess(role) && active && (
            <Button variant="link" busy={cancel.isPending} onClick={() => cancel.mutate(job.id)}>
              Stop
            </Button>
          )}
          {canProcess(role) && !active && job.state !== "completed" && (
            <Button variant="link" busy={retry.isPending} onClick={() => retry.mutate(job.id)}>
              Try again
            </Button>
          )}
        </div>
      </div>
      {active && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-action transition-[width] duration-500" style={{ width: `${job.progress}%` }} />
        </div>
      )}
    </li>
  );
}
