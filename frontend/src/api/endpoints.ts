import { requestBlob, requestData, requestJson, requestNothing, requestText } from "./client";
import type {
  AuditEntry,
  Credentials,
  DocumentSummary,
  DocumentVersion,
  Job,
  JobResults,
  JobState,
  ListedJob,
  Member,
  Page,
  Pipeline,
  PipelineInput,
  SearchFilters,
  SearchHit,
  Tokens,
  UploadOptions,
  UploadOutcome,
  User,
  Workspace,
} from "./types";

export const PAGE_SIZE = 30;
const MAX_PAGE = 100;

interface Slice {
  offset?: number;
  signal?: AbortSignal;
}

export const authApi = {
  register: (json: Credentials) => requestJson<User>("/auth/register", { method: "POST", json }),
  login: (json: Credentials) => requestJson<Tokens>("/auth/login", { method: "POST", json }),
  logout: () => requestNothing("/auth/logout", { method: "POST" }),
  me: () => requestJson<User>("/auth/me"),
};

export const workspacesApi = {
  list: () => requestJson<Page<Workspace>>("/workspaces", { query: { limit: MAX_PAGE } }),
  create: (name: string) => requestJson<Workspace>("/workspaces", { method: "POST", json: { name } }),
};

export function workspaceApi(workspaceId: string) {
  const root = `/workspaces/${workspaceId}`;
  const documents = `${root}/documents`;
  const jobs = `${root}/jobs`;
  const pipelines = `${root}/pipelines`;

  return {
    documents: {
      list: ({ offset = 0, signal, deleted }: Slice & { deleted?: boolean }) =>
        requestJson<Page<DocumentSummary>>(documents, { query: { limit: PAGE_SIZE, offset, deleted }, signal }),
      get: (id: string) => requestJson<DocumentSummary>(`${documents}/${id}`),
      tags: () => requestData<{ tags: string[] }>(`${documents}/tags`),
      versions: (id: string) =>
        requestJson<Page<DocumentVersion>>(`${documents}/${id}/versions`, { query: { limit: MAX_PAGE } }),
      restoreVersion: (id: string, number: number) =>
        requestJson<DocumentVersion>(`${documents}/${id}/versions/${number}/restore`, { method: "POST" }),
      download: (id: string, version: number) =>
        requestBlob(`${documents}/${id}/download`, { query: { version } }),
      setTags: (id: string, tags: string[]) =>
        requestJson<DocumentSummary>(`${documents}/${id}/tags`, { method: "PUT", json: { tags } }),
      remove: (id: string) => requestNothing(`${documents}/${id}`, { method: "DELETE" }),
      restore: (id: string) => requestJson<DocumentSummary>(`${documents}/${id}/restore`, { method: "POST" }),
      upload: async (file: File, options: UploadOptions) => {
        const form = new FormData();
        form.append("files", file);
        form.append("options", JSON.stringify(options));
        const { items } = await requestJson<{ items: [UploadOutcome] }>(`${documents}/upload`, {
          method: "POST",
          form,
        });
        return items[0];
      },
    },
    jobs: {
      list: ({ offset = 0, signal, state }: Slice & { state?: JobState }) =>
        requestJson<Page<ListedJob>>(jobs, { query: { limit: PAGE_SIZE, offset, state }, signal }),
      forVersion: (versionId: string) =>
        requestJson<Page<ListedJob>>(jobs, { query: { version_id: versionId, limit: PAGE_SIZE } }),
      create: (version_id: string, pipeline_id: string) =>
        requestJson<Job>(jobs, { method: "POST", json: { version_id, pipeline_id } }),
      results: (id: string) => requestData<JobResults>(`${jobs}/${id}/results`),
      text: (id: string) => requestText(`${jobs}/${id}/results/text`),
      cancel: (id: string) => requestJson<Job>(`${jobs}/${id}/cancel`, { method: "POST" }),
      retry: (id: string) => requestJson<Job>(`${jobs}/${id}/retry`, { method: "POST" }),
    },
    pipelines: {
      list: () => requestJson<Page<Pipeline>>(pipelines, { query: { limit: MAX_PAGE } }),
      create: (json: PipelineInput) => requestJson<Pipeline>(pipelines, { method: "POST", json }),
      replace: (id: string, json: PipelineInput) =>
        requestJson<Pipeline>(`${pipelines}/${id}`, { method: "PUT", json }),
    },
    search: ({ q, type, classification, tag, sort }: SearchFilters, { offset = 0, signal }: Slice) =>
      requestJson<Page<SearchHit>>(`${root}/search`, {
        query: { q, document_type: type, classification, tags: tag, sort, limit: PAGE_SIZE, offset },
        signal,
      }),
    members: () => requestJson<Page<Member>>(`${root}/members`, { query: { limit: MAX_PAGE } }),
    audit: ({ offset = 0, signal }: Slice) =>
      requestJson<Page<AuditEntry>>(`${root}/audit-logs`, { query: { limit: PAGE_SIZE, offset }, signal }),
  };
}

export type WorkspaceApi = ReturnType<typeof workspaceApi>;
