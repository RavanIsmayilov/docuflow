import clsx from "clsx";
import { isActive } from "@/api/queries";
import type { Job, Pipeline, StepKind, StepResult } from "@/api/types";
import { describeFailure } from "@/lib/failures";
import { formatDuration } from "@/lib/format";
import { STEP_COPY } from "@/lib/steps";
import { StepMark, type StepMarkState } from "@/ui/StepMark";
import { latestResults } from "./readFindings";

interface StepRow {
  kind: StepKind;
  state: StepMarkState;
  duration: number | null;
  error: string | null;
}

export function buildSteps(job: Job, results: StepResult[], pipeline: Pipeline | undefined): StepRow[] {
  const finished: StepRow[] = latestResults(results).map(({ type, success, duration_ms, error }) => ({
    kind: type,
    state: success ? "done" : "failed",
    duration: duration_ms,
    error: error && describeFailure(error.code, error.message),
  }));
  const complete = job.state === "completed";
  const upcoming: StepRow[] = complete
    ? []
    : (pipeline?.steps ?? []).slice(finished.length).map(({ kind }, index) => ({
        kind,
        state: index === 0 && isActive(job.state) && job.state !== "pending" ? "running" : "waiting",
        duration: null,
        error: null,
      }));
  return [...finished, ...upcoming];
}

export function StepList({ steps }: { steps: StepRow[] }) {
  return (
    <ol className="space-y-1.5">
      {steps.map(({ kind, state, duration, error }, index) => (
        <li key={index} className="grid grid-cols-[18px_1fr_auto] items-center gap-x-2.5">
          <StepMark state={state} />
          <span className={clsx(state === "waiting" && "text-muted")}>
            {state === "done" ? STEP_COPY[kind].done : STEP_COPY[kind].name}
          </span>
          {duration !== null && <span className="text-sm text-muted tabular-nums">{formatDuration(duration)}</span>}
          {error && <span className="col-start-2 col-end-4 text-sm text-alarm">{error}</span>}
        </li>
      ))}
    </ol>
  );
}
