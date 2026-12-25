import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { authApi, workspaceApi, workspacesApi } from "./endpoints";
import type { Job, JobState, Page, SearchFilters } from "./types";

const POLL_MS = 1000;
const LIST_POLL_MS = 3000;
const ACTIVE = new Set<string>(["pending", "leased", "processing"]);

export function isActive(state: string | undefined) {
  return state !== undefined && ACTIVE.has(state);
}

function nextOffset({ offset, items, total }: Page<unknown>) {
  const next = offset + items.length;
  return items.length > 0 && next < total ? next : undefined;
}

export const meQuery = queryOptions({ queryKey: ["me"], queryFn: authApi.me, staleTime: Infinity });

export const workspacesQuery = queryOptions({
  queryKey: ["workspaces"],
  queryFn: workspacesApi.list,
  staleTime: 60_000,
});

export const workspaceKey = (workspaceId: string) => ["workspace", workspaceId] as const;

export function documentsQuery(workspaceId: string, deleted = false) {
  return infiniteQueryOptions({
    queryKey: [...workspaceKey(workspaceId), "documents", { deleted }],
    queryFn: ({ pageParam, signal }) =>
      workspaceApi(workspaceId).documents.list({ offset: pageParam, signal, deleted }),
    initialPageParam: 0,
    getNextPageParam: nextOffset,
    refetchInterval: ({ state }) =>
      state.data?.pages.some((page) => page.items.some((item) => isActive(item.version.status)))
        ? LIST_POLL_MS
        : false,
  });
}

export function documentQuery(workspaceId: string, documentId: string) {
  return queryOptions({
    queryKey: [...workspaceKey(workspaceId), "document", documentId],
    queryFn: () => workspaceApi(workspaceId).documents.get(documentId),
  });
}

export function versionsQuery(workspaceId: string, documentId: string) {
  return queryOptions({
    queryKey: [...workspaceKey(workspaceId), "document", documentId, "versions"],
    queryFn: () => workspaceApi(workspaceId).documents.versions(documentId),
  });
}

export function versionJobsQuery(workspaceId: string, versionId: string) {
  return queryOptions({
    queryKey: [...workspaceKey(workspaceId), "jobs", "version", versionId],
    queryFn: () => workspaceApi(workspaceId).jobs.forVersion(versionId),
    refetchInterval: ({ state }) => (isActive(state.data?.items[0]?.state) ? POLL_MS : false),
  });
}

export function jobResultsQuery(workspaceId: string, job: Job) {
  return queryOptions({
    queryKey: [...workspaceKey(workspaceId), "jobs", job.id, "results", job.state, job.current_step, job.attempts],
    queryFn: () => workspaceApi(workspaceId).jobs.results(job.id),
    placeholderData: (previous) => (previous?.job.id === job.id ? previous : undefined),
  });
}

export function jobTextQuery(workspaceId: string, jobId: string | undefined) {
  return queryOptions({
    queryKey: [...workspaceKey(workspaceId), "text", jobId],
    queryFn: () => workspaceApi(workspaceId).jobs.text(jobId!),
    enabled: jobId !== undefined,
    staleTime: Infinity,
  });
}

export function jobsQuery(workspaceId: string, state?: JobState) {
  return infiniteQueryOptions({
    queryKey: [...workspaceKey(workspaceId), "jobs", "list", { state }],
    queryFn: ({ pageParam, signal }) => workspaceApi(workspaceId).jobs.list({ offset: pageParam, signal, state }),
    initialPageParam: 0,
    getNextPageParam: nextOffset,
    refetchInterval: LIST_POLL_MS,
  });
}

export function pipelinesQuery(workspaceId: string) {
  return queryOptions({
    queryKey: [...workspaceKey(workspaceId), "pipelines"],
    queryFn: () => workspaceApi(workspaceId).pipelines.list(),
  });
}

export function tagsQuery(workspaceId: string) {
  return queryOptions({
    queryKey: [...workspaceKey(workspaceId), "tags"],
    queryFn: () => workspaceApi(workspaceId).documents.tags(),
  });
}

export function searchQuery(workspaceId: string, filters: SearchFilters) {
  return infiniteQueryOptions({
    queryKey: [...workspaceKey(workspaceId), "search", filters],
    queryFn: ({ pageParam, signal }) => workspaceApi(workspaceId).search(filters, { offset: pageParam, signal }),
    initialPageParam: 0,
    getNextPageParam: nextOffset,
  });
}

export function membersQuery(workspaceId: string) {
  return queryOptions({
    queryKey: [...workspaceKey(workspaceId), "members"],
    queryFn: () => workspaceApi(workspaceId).members(),
  });
}

export function auditQuery(workspaceId: string) {
  return infiniteQueryOptions({
    queryKey: [...workspaceKey(workspaceId), "audit"],
    queryFn: ({ pageParam, signal }) => workspaceApi(workspaceId).audit({ offset: pageParam, signal }),
    initialPageParam: 0,
    getNextPageParam: nextOffset,
  });
}
