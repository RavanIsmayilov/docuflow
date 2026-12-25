import type { Pipeline } from "@/api/types";
import { db, findVersion, type DemoJob, type DemoVersion } from "./db";
import { runStep } from "./steps";

const UNREADABLE = { code: "extraction_failed", message: "Document extraction failed safely." };
const QUEUE_DELAY_MS = 700;

const stepDuration = (index: number) => 430 + ((index * 137) % 260);

export function createJob(version: DemoVersion, pipeline: Pipeline, at = new Date()): DemoJob {
  const job: DemoJob = {
    id: crypto.randomUUID(),
    workspace_id: pipeline.workspace_id,
    version_id: version.id,
    pipeline_id: pipeline.id,
    state: "pending",
    current_step: 0,
    attempts: 0,
    max_attempts: pipeline.max_retries + 1,
    available_at: at.toISOString(),
    started_at: null,
    completed_at: null,
    failure_code: null,
    failure_message: null,
    progress: 0,
    created_at: at.toISOString(),
    steps: structuredClone(pipeline.steps),
    results: [],
  };
  version.status = "pending";
  db.jobs.unshift(job);
  return job;
}

function begin(job: DemoJob, version: DemoVersion, at: Date) {
  job.state = "processing";
  job.attempts += 1;
  job.started_at ??= at.toISOString();
  version.status = "processing";
}

function finish(job: DemoJob, version: DemoVersion, state: "completed" | "dead-lettered", at: Date) {
  job.state = state;
  job.completed_at = at.toISOString();
  version.status = state;
}

function advance(job: DemoJob, version: DemoVersion, at: Date) {
  const index = job.current_step;
  const step = job.steps[index]!;
  const unreadable = step.kind === "text_extraction" && version.text === "";
  job.results.push({
    id: crypto.randomUUID(),
    step: index,
    type: step.kind,
    data: unreadable ? {} : runStep(step, version),
    duration_ms: stepDuration(index),
    success: !unreadable,
    error: unreadable ? UNREADABLE : null,
    result_version: job.attempts,
  });
  if (unreadable) {
    job.failure_code = UNREADABLE.code;
    job.failure_message = UNREADABLE.message;
    finish(job, version, "dead-lettered", at);
    return;
  }
  job.current_step += 1;
  job.progress = (job.current_step / job.steps.length) * 100;
  if (job.current_step === job.steps.length) finish(job, version, "completed", at);
}

export function runJob(job: DemoJob) {
  const { version } = findVersion(job.version_id)!;

  function tick() {
    if (job.state !== "processing") return;
    advance(job, version, new Date());
    schedule();
  }

  function schedule() {
    if (job.state === "processing") setTimeout(tick, stepDuration(job.current_step));
  }

  setTimeout(() => {
    if (job.state !== "pending") return;
    begin(job, version, new Date());
    schedule();
  }, QUEUE_DELAY_MS);
}

export function runJobInstantly(job: DemoJob, at: Date) {
  const { version } = findVersion(job.version_id)!;
  let clock = at.getTime();
  begin(job, version, at);
  while (job.state === "processing") {
    clock += stepDuration(job.current_step);
    advance(job, version, new Date(clock));
  }
}
