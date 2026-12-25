import type { DocumentSummary } from "@/api/types";
import { DemoNote } from "@/ui/DemoNote";
import { LoadMore } from "@/ui/LoadMore";
import { DeletedDocuments } from "./DeletedDocuments";
import { DocumentRow } from "./DocumentRow";

interface DocumentListProps {
  documents: DocumentSummary[];
  selectedId: string;
  query: Parameters<typeof LoadMore>[0]["query"];
}

export function DocumentList({ documents, selectedId, query }: DocumentListProps) {
  return (
    <nav aria-label="Documents">
      <ul className="-mx-3.5 space-y-0.5">
        {documents.map((document) => (
          <li key={document.id}>
            <DocumentRow document={document} selected={document.id === selectedId} />
          </li>
        ))}
      </ul>
      <LoadMore query={query} />
      <DeletedDocuments />
      <DemoNote />
    </nav>
  );
}
