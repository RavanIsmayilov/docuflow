import type {
  AuditEntry,
  DocumentSummary,
  DocumentVersion,
  Extension,
  Job,
  ListedJob,
  Pipeline,
  StepResult,
  Workspace,
} from "@/api/types";

export interface DemoDocument extends Omit<DocumentSummary, "version"> {
  workspace_id: string;
  versions: DemoVersion[];
}

export interface DemoVersion extends Omit<DocumentVersion, "current"> {
  text: string;
  content: Blob | null;
}

export interface DemoJob extends Job {
  workspace_id: string;
  steps: Pipeline["steps"];
  results: StepResult[];
}

export const DEMO_USER = { id: "0d0c0000-0000-4000-8000-000000000001", email: "leyla@northwind.example" };

export const db = {
  workspaces: [] as Workspace[],
  documents: [] as DemoDocument[],
  pipelines: [] as Pipeline[],
  jobs: [] as DemoJob[],
  audit: [] as (AuditEntry & { workspace_id: string })[],
};

export function currentVersion(document: DemoDocument) {
  return document.versions.at(-1)!;
}

export function findVersion(versionId: string) {
  for (const document of db.documents) {
    const version = document.versions.find(({ id }) => id === versionId);
    if (version) return { document, version };
  }
  return null;
}

export function viewVersion(version: DemoVersion, document: DemoDocument): DocumentVersion {
  const { text: _text, content: _content, ...view } = version;
  return { ...view, current: version.number === document.current_version };
}

export function viewDocument(document: DemoDocument): DocumentSummary {
  const { versions: _versions, workspace_id: _workspace, ...view } = document;
  return { ...view, version: viewVersion(currentVersion(document), document) };
}

export function viewJob(job: DemoJob): ListedJob {
  const { workspace_id: _workspace, steps: _steps, results: _results, ...view } = job;
  const { document, version } = findVersion(job.version_id)!;
  return {
    ...view,
    document_id: document.id,
    version_number: version.number,
    filename: version.original_filename,
  };
}

export function record(workspaceId: string, action: string, entityId: string, at = new Date()) {
  db.audit.unshift({
    id: crypto.randomUUID(),
    workspace_id: workspaceId,
    actor_id: DEMO_USER.id,
    action,
    entity_type: action.split(".")[0]!.replace("version", "document"),
    entity_id: entityId,
    timestamp: at.toISOString(),
    metadata: {},
  });
}

interface VersionInput {
  filename: string;
  extension: Extension;
  text: string;
  content: Blob | null;
  sha256: string;
  size: number;
  at: Date;
  pages?: number;
  sheets?: number;
}

export function addVersion(document: DemoDocument, input: VersionInput) {
  const version: DemoVersion = {
    id: crypto.randomUUID(),
    document_id: document.id,
    number: document.versions.length + 1,
    original_filename: input.filename,
    extension: input.extension,
    size: input.size,
    sha256: input.sha256,
    status: "uploaded",
    page_count: input.pages ?? null,
    sheet_count: input.sheets ?? null,
    character_count: null,
    language: null,
    created_at: input.at.toISOString(),
    text: input.text,
    content: input.content,
  };
  document.versions.push(version);
  document.current_version = version.number;
  document.filename = input.filename;
  return version;
}

export function addDocument(workspaceId: string, tags: string[], at: Date, id: string = crypto.randomUUID()) {
  const document: DemoDocument = {
    id,
    workspace_id: workspaceId,
    filename: "",
    current_version: 0,
    tags,
    deleted_at: null,
    created_at: at.toISOString(),
    versions: [],
  };
  db.documents.unshift(document);
  return document;
}
