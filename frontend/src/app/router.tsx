import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";
import type { Extension, JobState, SearchFilters, SearchSort } from "@/api/types";
import { ActivityPage } from "@/features/activity/ActivityPage";
import { DocumentsPage } from "@/features/documents/DocumentsPage";
import { JobsPage } from "@/features/jobs/JobsPage";
import { PipelineEditorPage } from "@/features/pipelines/PipelineEditorPage";
import { PipelinesPage } from "@/features/pipelines/PipelinesPage";
import { SearchPage } from "@/features/search/SearchPage";
import { FORMAT_NAMES } from "@/lib/format";
import { STATUS_COPY } from "@/lib/status";
import { NotFound } from "./NotFound";
import { Root } from "./Root";
import { Home } from "./Home";
import { WorkspaceLayout } from "./WorkspaceLayout";

export interface DocumentSearch {
  version?: number;
  against?: number;
  plain?: boolean;
}

export interface JobsSearch {
  state?: JobState;
}

const SORTS = new Set<unknown>(["relevance", "uploaded_desc", "uploaded_asc", "filename"]);

const text = (value: unknown) => (value === undefined || value === "" ? undefined : String(value));
const versionNumber = (value: unknown) => (Number.isInteger(value) && Number(value) > 0 ? Number(value) : undefined);

const rootRoute = createRootRoute({ component: Root, notFoundComponent: NotFound });

const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: Home });

const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/$workspaceId",
  component: WorkspaceLayout,
});

const workspaceIndexRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/",
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/$workspaceId/documents", params, replace: true });
  },
});

const documentsRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "documents",
  component: DocumentsPage,
});

const documentRoute = createRoute({
  getParentRoute: () => documentsRoute,
  path: "$documentId",
  validateSearch: (search): DocumentSearch => ({
    version: versionNumber(search.version),
    against: versionNumber(search.against),
    plain: search.plain === true || undefined,
  }),
});

const searchRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "search",
  validateSearch: (search): SearchFilters => ({
    q: text(search.q),
    type: String(search.type) in FORMAT_NAMES ? (search.type as Extension) : undefined,
    classification: text(search.classification),
    tag: text(search.tag),
    sort: SORTS.has(search.sort) ? (search.sort as SearchSort) : undefined,
  }),
  component: SearchPage,
});

const pipelinesRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "pipelines",
  component: PipelinesPage,
});

const pipelineRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "pipelines/$pipelineId",
  component: PipelineEditorPage,
});

const jobsRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "jobs",
  validateSearch: (search): JobsSearch => ({
    state: String(search.state) in STATUS_COPY && search.state !== "uploaded" ? (search.state as JobState) : undefined,
  }),
  component: JobsPage,
});

const activityRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "activity",
  component: ActivityPage,
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([
    homeRoute,
    workspaceRoute.addChildren([
      workspaceIndexRoute,
      documentsRoute.addChildren([documentRoute]),
      searchRoute,
      pipelinesRoute,
      pipelineRoute,
      jobsRoute,
      activityRoute,
    ]),
  ]),
  scrollRestoration: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
