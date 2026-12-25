import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { pipelinesQuery } from "@/api/queries";
import { useWorkspace } from "@/app/workspace";
import { standardPipeline } from "@/lib/steps";
import { LoadError, Notice } from "@/ui/Notice";
import { Skeleton } from "@/ui/Skeleton";
import { PipelineForm } from "./PipelineForm";

export function PipelineEditorPage() {
  const { id: workspaceId } = useWorkspace();
  const { pipelineId } = useParams({ from: "/$workspaceId/pipelines/$pipelineId" });
  const { data, error, refetch } = useQuery(pipelinesQuery(workspaceId));
  const isNew = pipelineId === "new";
  const pipeline = data?.items.find(({ id }) => id === pipelineId);

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        to="/$workspaceId/pipelines"
        params={{ workspaceId }}
        className="mb-5 inline-flex items-center gap-1.5 rounded-sm font-medium text-action"
      >
        <ArrowLeft aria-hidden className="size-4" /> All pipelines
      </Link>
      {error && <LoadError error={error} onRetry={refetch} />}
      {!data && !error && <Skeleton />}
      {isNew && <PipelineForm initial={{ ...standardPipeline(), name: "", description: "" }} />}
      {pipeline && <PipelineForm key={pipeline.revision} id={pipeline.id} initial={pipeline} />}
      {data && !isNew && !pipeline && <Notice title="This pipeline does not exist" />}
    </div>
  );
}
