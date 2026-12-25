import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import type { SearchHit } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { capitalize, documentTitle, formatDate, UNCLASSIFIED, versionSummary } from "@/lib/format";
import { parseSnippet } from "./snippet";

export function SearchResult({ hit }: { hit: SearchHit }) {
  const { id: workspaceId } = useWorkspace();
  const { document, classification, snippet_html } = hit;
  const parts = useMemo(() => parseSnippet(snippet_html), [snippet_html]);
  const facts = [
    classification && classification !== UNCLASSIFIED && capitalize(classification),
    versionSummary(document.version),
    formatDate(document.version.created_at),
  ].filter(Boolean);

  return (
    <li className="py-5">
      <h2 className="text-xl font-bold tracking-tight">
        <Link
          to="/$workspaceId/documents/$documentId"
          params={{ workspaceId, documentId: document.id }}
          search={{ plain: true }}
          className="rounded-sm hover:text-action"
        >
          {documentTitle(document.filename)}
        </Link>
      </h2>
      <p className="mt-1 max-w-[70ch] text-lg wrap-anywhere">
        {parts.map(({ text, marked }, index) => (marked ? <mark key={index}>{text}</mark> : text))}
      </p>
      <p className="mt-2 text-sm text-muted">{facts.join(", ")}</p>
    </li>
  );
}
