import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { jobsQuery } from "@/api/queries";
import type { JobState } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { STATUS_COPY } from "@/lib/status";
import { LoadMore } from "@/ui/LoadMore";
import { LoadError, Notice } from "@/ui/Notice";
import { PageHeader, Sheet } from "@/ui/PageHeader";
import { Select, type Option } from "@/ui/Select";
import { Skeleton } from "@/ui/Skeleton";
import { JobRow } from "./JobRow";

const FILTERED: JobState[] = ["pending", "processing", "completed", "failed", "dead-lettered", "cancelled"];

const OPTIONS: Option<JobState | "">[] = [
  { value: "", label: "Everything" },
  ...FILTERED.map((value) => ({ value, label: STATUS_COPY[value].label })),
];

export function JobsPage() {
  const { id: workspaceId } = useWorkspace();
  const { state } = useSearch({ from: "/$workspaceId/jobs" });
  const navigate = useNavigate({ from: "/$workspaceId/jobs" });
  const query = useInfiniteQuery(jobsQuery(workspaceId, state));
  const jobs = query.data?.pages.flatMap(({ items }) => items) ?? [];

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Processing">
        <Select
          label="Show"
          value={state ?? ""}
          options={OPTIONS}
          onChange={(next) => navigate({ search: { state: next || undefined }, replace: true })}
        />
      </PageHeader>
      {query.error && <LoadError error={query.error} onRetry={query.refetch} />}
      {query.isPending && <Skeleton />}
      {query.isSuccess && jobs.length === 0 && (
        <Notice title="Nothing here">Every document you process shows up in this list.</Notice>
      )}
      {jobs.length > 0 && (
        <Sheet>
          <ul className="divide-y divide-line">
            {jobs.map((job) => (
              <JobRow key={job.id} job={job} />
            ))}
          </ul>
          <LoadMore query={query} />
        </Sheet>
      )}
    </div>
  );
}
