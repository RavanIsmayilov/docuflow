import type { Extension, UploadOptions, UploadOutcome } from "@/api/types";
import { addDocument, addVersion, db, record, viewVersion } from "../db";
import { DemoError, required, type DemoRequest } from "../http";

const READABLE = new Set(["txt", "csv", "json"]);
const MAX_BYTES = 2 * 1024 * 1024;

async function sha256(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function parseCsv(content: string) {
  return content
    .split(/\r?\n/)
    .map((line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)])
    .map((cells) => cells.slice(0, cells.length > 1 ? -1 : 1).map(([, cell = ""]) => cell.replace(/^"|"$/g, "").replaceAll('""', '"')))
    .map((cells) => cells.join("\t"))
    .join("\n");
}

function parseJson(content: string) {
  const value: unknown = JSON.parse(content);
  return (Array.isArray(value) ? value : [value]).map((record) => JSON.stringify(record)).join("\n");
}

async function readText(file: File, extension: string) {
  const content = await file.text();
  if (extension === "csv") return parseCsv(content);
  if (extension === "json") return parseJson(content);
  return content.replaceAll("\r\n", "\n");
}

function reject(file: File, code: string, message: string): UploadOutcome {
  return { status: "rejected", filename: file.name, error: { code, message } };
}

function findMatches(workspaceId: string, digest: string) {
  return db.documents
    .filter(({ workspace_id, deleted_at }) => workspace_id === workspaceId && !deleted_at)
    .flatMap(({ versions }) => versions.filter((version) => version.sha256 === digest))
    .map(({ document_id, number, original_filename }) => ({ document_id, version: number, filename: original_filename }));
}

async function store(workspaceId: string, file: File, options: UploadOptions): Promise<UploadOutcome> {
  const extension = file.name.split(".").at(-1)?.toLowerCase() ?? "";
  if (!READABLE.has(extension)) {
    return reject(file, "demo_format", "This demo has no server, so it only reads text, CSV and JSON files.");
  }
  if (file.size === 0) return reject(file, "empty_file", "Uploaded file is empty.");
  if (file.size > MAX_BYTES) return reject(file, "file_too_large", "This demo accepts files up to 2 MB.");

  const digest = await sha256(file);
  const matches = findMatches(workspaceId, digest);
  if (matches.length > 0 && options.duplicate_action === "ask") {
    return { status: "decision_required", filename: file.name, matches };
  }

  let text: string;
  try {
    text = await readText(file, extension);
  } catch {
    return reject(file, "malformed_document", "Document structure is invalid or unsupported.");
  }

  const at = new Date();
  const document = options.document_id
    ? required(db.documents.find(({ id }) => id === options.document_id), "Document")
    : addDocument(workspaceId, options.tags ?? [], at);
  const version = addVersion(document, {
    filename: file.name,
    extension: extension as Extension,
    text,
    content: file,
    sha256: digest,
    size: file.size,
    at,
  });
  record(workspaceId, version.number === 1 ? "document.uploaded" : "version.created", document.id);
  return { status: "created", document_id: document.id, version: viewVersion(version, document) };
}

export async function upload({ params, form }: DemoRequest) {
  const files = form?.getAll("files").filter((entry) => entry instanceof File) ?? [];
  if (files.length === 0) throw new DemoError("missing_files", "Choose a file to add.", 422);
  const options = JSON.parse(String(form?.get("options") ?? "{}")) as UploadOptions;
  return { items: await Promise.all(files.map((file) => store(params.workspace!, file, options))) };
}
