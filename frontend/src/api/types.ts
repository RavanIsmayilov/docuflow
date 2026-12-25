export type Role = "owner" | "manager" | "processor" | "viewer";

export type Extension = "pdf" | "docx" | "xlsx" | "txt" | "csv" | "json";

export type JobState =
  | "pending"
  | "leased"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled"
  | "dead-lettered";

export type VersionStatus = JobState | "uploaded";

export type StepKind =
  | "file_validation"
  | "metadata_extraction"
  | "text_extraction"
  | "text_normalization"
  | "whitespace_cleanup"
  | "language_detection"
  | "keyword_extraction"
  | "email_detection"
  | "phone_detection"
  | "date_detection"
  | "monetary_detection"
  | "regex_extraction"
  | "classification"
  | "sensitive_summary"
  | "search_indexing"
  | "json_result";

export type FailurePolicy = "stop" | "skip_optional" | "retry";

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface Tokens {
  access_token: string;
  refresh_token: string;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface User {
  id: string;
  email: string;
}

export interface Workspace {
  id: string;
  name: string;
  role: Role;
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  number: number;
  current: boolean;
  original_filename: string;
  extension: Extension;
  size: number;
  sha256: string;
  status: VersionStatus;
  page_count: number | null;
  sheet_count: number | null;
  character_count: number | null;
  language: string | null;
  created_at: string;
}

export interface DocumentSummary {
  id: string;
  filename: string;
  current_version: number;
  tags: string[];
  deleted_at: string | null;
  created_at: string;
  version: DocumentVersion;
}

export interface Job {
  id: string;
  version_id: string;
  pipeline_id: string;
  state: JobState;
  current_step: number;
  attempts: number;
  max_attempts: number;
  available_at: string;
  started_at: string | null;
  completed_at: string | null;
  failure_code: string | null;
  failure_message: string | null;
  progress: number;
  created_at: string;
}

export interface ListedJob extends Job {
  document_id: string;
  version_number: number;
  filename: string;
}

export interface StepResult {
  id: string;
  step: number;
  type: StepKind;
  data: Record<string, unknown>;
  duration_ms: number;
  success: boolean;
  error: { code: string; message: string } | null;
  result_version: number;
}

export interface JobResults {
  job: Job;
  results: StepResult[];
}

export interface ClassificationRule {
  label: string;
  required_keywords: string[];
  optional_keywords: string[];
  minimum_score: number;
}

export interface StepConfig {
  pattern?: string | null;
  keyword_count?: number;
  rules?: ClassificationRule[];
}

export interface PipelineStep {
  kind: StepKind;
  optional: boolean;
  config: StepConfig;
}

export interface PipelineInput {
  name: string;
  description: string;
  steps: PipelineStep[];
  enabled: boolean;
  failure_policy: FailurePolicy;
  max_retries: number;
  timeout_seconds: number;
}

export interface Pipeline extends PipelineInput {
  id: string;
  workspace_id: string;
  revision: number;
  created_at: string;
}

export interface SearchFilters {
  q?: string;
  type?: Extension;
  classification?: string;
  tag?: string;
  sort?: SearchSort;
}

export type SearchSort = "relevance" | "uploaded_desc" | "uploaded_asc" | "filename";

export interface SearchHit {
  document: DocumentSummary;
  relevance: number;
  snippet_html: string;
  classification: string | null;
}

export type DuplicateAction = "ask" | "new" | "version";

export interface UploadOptions {
  duplicate_action: DuplicateAction;
  document_id?: string;
  tags?: string[];
}

export interface DuplicateMatch {
  document_id: string;
  version: number;
  filename: string;
}

export type UploadOutcome =
  | { status: "created"; document_id: string; version: DocumentVersion }
  | { status: "decision_required"; filename: string; matches: DuplicateMatch[] }
  | { status: "rejected"; filename: string; error: { code: string; message: string } };

export interface AuditEntry {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  timestamp: string;
  metadata: Record<string, unknown>;
}

export interface Member {
  user_id: string;
  email: string;
  role: Role;
}
