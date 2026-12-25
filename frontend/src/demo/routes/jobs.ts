import { isActive } from "@/api/queries";
import { db, findVersion, record, viewJob } from "../db";
import { DemoError, paginate, required, route, type DemoRequest } from "../http";
import { createJob, runJob } from "../worker";

const ROOT = "/workspaces/:workspace/jobs";

function find({ params }: DemoRequest) {
  return required(db.jobs.find(({ id }) => id === params.job), "Job");
}

export function registerJobRoutes() {
  route("GET", ROOT, ({ params, query }) => {
    const state = query.get("state");
    const versionId = query.get("version_id");
    const jobs = db.jobs.filter(
      (job) =>
        job.workspace_id === params.workspace &&
        (!state || job.state === state) &&
        (!versionId || job.version_id === versionId),
    );
    return paginate(jobs.map(viewJob), query);
  });
  route("POST", ROOT, ({ params, json }) => {
    const body = json<{ version_id: string; pipeline_id: string }>();
    const { version } = required(findVersion(body.version_id), "Document version");
    const pipeline = required(db.pipelines.find(({ id }) => id === body.pipeline_id), "Pipeline");
    const running = db.jobs.some((job) => job.version_id === version.id && job.pipeline_id === pipeline.id && isActive(job.state));
    if (running) {
      throw new DemoError("duplicate_job", "An active job already exists for this version and pipeline.", 409);
    }
    const job = createJob(version, pipeline);
    record(params.workspace!, "job.created", job.id);
    runJob(job);
    return viewJob(job);
  });
  route("GET", `${ROOT}/:job/results`, (request) => {
    const job = find(request);
    return { data: { job: viewJob(job), results: job.results } };
  });
  route("GET", `${ROOT}/:job/results/text`, (request) => required(findVersion(find(request).version_id), "Text").version.text);
  route("POST", `${ROOT}/:job/cancel`, (request) => {
    const job = find(request);
    job.state = "cancelled";
    job.completed_at = new Date().toISOString();
    findVersion(job.version_id)!.version.status = "cancelled";
    record(job.workspace_id, "job.cancelled", job.id);
    return viewJob(job);
  });
  route("POST", `${ROOT}/:job/retry`, (request) => {
    const job = find(request);
    job.state = "pending";
    job.completed_at = null;
    job.failure_code = null;
    job.failure_message = null;
    job.available_at = new Date().toISOString();
    findVersion(job.version_id)!.version.status = "pending";
    record(job.workspace_id, "job.retried", job.id);
    runJob(job);
    return viewJob(job);
  });
}
