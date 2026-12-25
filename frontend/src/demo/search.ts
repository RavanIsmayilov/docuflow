import type { SearchHit } from "@/api/types";
import { currentVersion, db, viewDocument, type DemoDocument } from "./db";

const SNIPPET_WORDS = 20;
const LEAD_WORDS = 7;
const MAX_FRAGMENTS = 2;
const PLAIN_LENGTH = 220;

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => escapes[char]!);
const tokenize = (value: string): string[] => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function snippet(text: string, terms: Set<string>) {
  if (terms.size === 0) return escapeHtml(text.slice(0, PLAIN_LENGTH));
  const parts = text.split(/\s+/);
  const hits = (part: string) => tokenize(part).some((token) => terms.has(token));
  const render = (from: number) =>
    parts
      .slice(from, from + SNIPPET_WORDS)
      .map((part) => (hits(part) ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)))
      .join(" ");
  const starts = [...terms]
    .map((term) => Math.max(0, parts.findIndex((part) => tokenize(part).includes(term)) - LEAD_WORDS))
    .sort((left, right) => left - right)
    .filter((start, index, all) => index === 0 || start - all[index - 1]! >= SNIPPET_WORDS);
  return starts.slice(0, MAX_FRAGMENTS).map(render).join(" … ");
}

export function indexedResult(document: DemoDocument) {
  const { id } = currentVersion(document);
  return db.jobs.find(
    ({ version_id, state, steps }) =>
      version_id === id && state === "completed" && steps.some(({ kind }) => kind === "search_indexing"),
  );
}

function toHit(document: DemoDocument, terms: Set<string>): SearchHit | null {
  const version = currentVersion(document);
  const job = indexedResult(document);
  const counts = tokenize(version.text).filter((token) => terms.has(token));
  if (terms.size > 0 && (!job || new Set(counts).size < terms.size)) return null;
  const type = job?.results.find((result) => result.type === "classification")?.data.selected_class;
  return {
    document: viewDocument(document),
    relevance: counts.length,
    snippet_html: job ? snippet(version.text, terms) : "",
    classification: type ? String(type) : null,
  };
}

const uploaded = ({ document }: SearchHit) => Date.parse(document.version.created_at);

const SORTS: Record<string, (left: SearchHit, right: SearchHit) => number> = {
  relevance: (left, right) => right.relevance - left.relevance,
  uploaded_desc: (left, right) => uploaded(right) - uploaded(left),
  uploaded_asc: (left, right) => uploaded(left) - uploaded(right),
  filename: (left, right) => left.document.filename.localeCompare(right.document.filename),
};

export function searchDocuments(workspaceId: string, query: URLSearchParams) {
  const terms = new Set(tokenize(query.get("q") ?? ""));
  const type = query.get("document_type");
  const classification = query.get("classification");
  const tag = query.get("tags");
  return db.documents
    .filter((document) => document.workspace_id === workspaceId && !document.deleted_at)
    .filter((document) => !type || currentVersion(document).extension === type)
    .filter((document) => !tag || document.tags.includes(tag))
    .map((document) => toHit(document, terms))
    .filter((hit) => hit !== null)
    .filter((hit) => !classification || hit.classification === classification)
    .sort(SORTS[query.get("sort") ?? "relevance"]);
}
