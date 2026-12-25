import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { isActive, jobTextQuery, versionJobsQuery } from "@/api/queries";
import { useWorkspace } from "@/app/workspace";
import { useRefreshWorkspace } from "./mutations";

export function useVersionJobs(versionId: string) {
  const { id: workspaceId } = useWorkspace();
  const query = useQuery(versionJobsQuery(workspaceId, versionId));
  const jobs = query.data?.items ?? [];
  return {
    query,
    latest: jobs[0],
    completed: jobs.find(({ state }) => state === "completed"),
  };
}

export function useVersionText(versionId: string) {
  const { id: workspaceId } = useWorkspace();
  const { query, latest, completed } = useVersionJobs(versionId);
  const text = useQuery(jobTextQuery(workspaceId, completed?.id));
  return {
    latest,
    text: text.data,
    isPending: query.isPending || (completed !== undefined && text.isPending),
    error: query.error ?? text.error,
    refetch: () => Promise.all([query.refetch(), completed && text.refetch()]),
  };
}

export function useRefreshWhenProcessed(versionId: string) {
  const { latest } = useVersionJobs(versionId);
  const refresh = useRefreshWorkspace();
  const active = isActive(latest?.state);
  const wasActive = useRef(false);

  useEffect(() => {
    if (wasActive.current && !active) refresh();
    wasActive.current = active;
  });
}
