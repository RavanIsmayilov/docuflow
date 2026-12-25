import { useQuery } from "@tanstack/react-query";
import { isActive, jobResultsQuery, pipelinesQuery } from "@/api/queries";
import type { DocumentVersion, Job } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { canProcess } from "@/lib/access";
import { formatDuration, formatTime } from "@/lib/format";
import { Button } from "@/ui/Button";
import { useJobActions } from "../mutations";
import { ProcessButton } from "../ProcessButton";
import { useVersionJobs } from "../useVersionJob";
import { Panel } from "./Panel";
import { buildSteps, StepList } from "./StepList";

export function ProcessingPanel({ version }: { version: DocumentVersion }) {
  const { latest } = useVersionJobs(version.id);
  return latest ? <JobPanel job={latest} /> : null;
}

function heading({ state, started_at, completed_at, attempts, available_at }: Job) {
  if (state === "completed" && started_at && completed_at) {
    return `Processed in ${formatDuration(Date.parse(completed_at) - Date.parse(started_at))}`;
  }
  if (state === "pending" && attempts > 0) return `Trying again at ${formatTime(available_at)}`;
  if (state === "pending") return "Waiting for a worker";
  if (isActive(state)) return "Processing";
  return state === "cancelled" ? "Cancelled" : "Processing failed";
}

function JobPanel({ job }: { job: Job }) {
  const { id: workspaceId, role } = useWorkspace();
  const { data } = useQuery(jobResultsQuery(workspaceId, job));
  const { data: pipelines } = useQuery(pipelinesQuery(workspaceId));
  const { cancel, retry } = useJobActions();
  const active = isActive(job.state);
  const pipeline = pipelines?.items.find(({ id }) => id === job.pipeline_id);
  const steps = buildSteps(job, data?.results ?? [], pipeline);

  return (
    <Panel title={heading(job)}>
      <StepList steps={steps} />
      {canProcess(role) && (
        <div className="mt-3">
          {active && (
            <Button variant="link" busy={cancel.isPending} onClick={() => cancel.mutate(job.id)}>
              Stop processing
            </Button>
          )}
          {job.state === "completed" && <ProcessButton versionId={job.version_id} label="Process again" variant="link" />}
          {!active && job.state !== "completed" && (
            <Button variant="link" busy={retry.isPending} onClick={() => retry.mutate(job.id)}>
              Try again
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}
