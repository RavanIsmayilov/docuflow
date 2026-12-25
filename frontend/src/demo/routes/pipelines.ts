import type { Pipeline, PipelineInput } from "@/api/types";
import { db, record } from "../db";
import { paginate, required, route } from "../http";

const ROOT = "/workspaces/:workspace/pipelines";

export function addPipeline(workspaceId: string, input: PipelineInput, at = new Date()): Pipeline {
  const pipeline: Pipeline = {
    ...input,
    id: crypto.randomUUID(),
    workspace_id: workspaceId,
    revision: 1,
    created_at: at.toISOString(),
  };
  db.pipelines.unshift(pipeline);
  record(workspaceId, "pipeline.created", pipeline.id, at);
  return pipeline;
}

export function registerPipelineRoutes() {
  route("GET", ROOT, ({ params, query }) =>
    paginate(
      db.pipelines.filter(({ workspace_id }) => workspace_id === params.workspace),
      query,
    ),
  );
  route("POST", ROOT, ({ params, json }) => addPipeline(params.workspace!, json<PipelineInput>()));
  route("PUT", `${ROOT}/:pipeline`, ({ params, json }) => {
    const pipeline = required(db.pipelines.find(({ id }) => id === params.pipeline), "Pipeline");
    Object.assign(pipeline, json<PipelineInput>());
    pipeline.revision += 1;
    record(pipeline.workspace_id, "pipeline.updated", pipeline.id);
    return pipeline;
  });
}
