import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { pipelinesQuery } from "@/api/queries";
import { useWorkspace } from "@/app/workspace";
import { canManage } from "@/lib/access";
import { plural } from "@/lib/format";
import { STEP_COPY } from "@/lib/steps";
import { buttonClass } from "@/ui/Button";
import { LoadError, Notice } from "@/ui/Notice";
import { PageHeader } from "@/ui/PageHeader";
import { Skeleton } from "@/ui/Skeleton";

export function PipelinesPage() {
  const { id: workspaceId, role } = useWorkspace();
  const { data, error, isPending, refetch } = useQuery(pipelinesQuery(workspaceId));
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Pipelines">
        {canManage(role) && (
          <Link
            to="/$workspaceId/pipelines/$pipelineId"
            params={{ workspaceId, pipelineId: "new" }}
            className={buttonClass("plain")}
          >
            New pipeline
          </Link>
        )}
      </PageHeader>
      {error && <LoadError error={error} onRetry={refetch} />}
      {isPending && <Skeleton />}
      {data?.items.length === 0 && (
        <Notice title="No pipelines yet">A pipeline is the list of steps a document goes through after you add it.</Notice>
      )}
      <ul className="grid gap-6 md:grid-cols-2">
        {data?.items.map(({ id, name, description, steps, enabled }) => (
          <li key={id}>
            <Link
              to="/$workspaceId/pipelines/$pipelineId"
              params={{ workspaceId, pipelineId: id }}
              className="block h-full rounded-md bg-sheet p-7 shadow-sheet transition-transform hover:-translate-y-0.5"
            >
              <h2 className="text-xl font-bold tracking-tight">{name}</h2>
              <p className="mt-0.5 text-sm text-muted">
                {plural(steps.length, "step")}
                {!enabled && ", turned off"}
              </p>
              {description && <p className="mt-3">{description}</p>}
              <ol className="mt-4 list-inside list-decimal space-y-0.5 text-muted">
                {steps.map(({ kind }, index) => (
                  <li key={index}>{STEP_COPY[kind].name}</li>
                ))}
              </ol>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
