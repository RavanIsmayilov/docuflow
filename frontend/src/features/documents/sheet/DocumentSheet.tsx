import type { DocumentSummary, DocumentVersion } from "@/api/types";
import { documentTitle } from "@/lib/format";
import type { VersionChoice } from "../useVersionChoice";
import { ChangesView } from "./ChangesView";
import { CompareBar } from "./CompareBar";
import { DocumentMenu } from "./DocumentMenu";
import { PlainView } from "./PlainView";

interface DocumentSheetProps {
  document: DocumentSummary;
  versions: DocumentVersion[];
  choice: VersionChoice;
}

export function DocumentSheet({ document, versions, choice }: DocumentSheetProps) {
  const { shown, previous, comparing } = choice;
  const title = documentTitle(document.filename);
  return (
    <div className="paper-stack min-w-0 self-start" {...(versions.length === 1 ? { "data-single": true } : {})}>
      <article className="min-h-[70vh] rounded-md bg-sheet px-6 py-8 shadow-sheet sm:px-13 sm:py-11">
        <header className="mb-7">
          <div className="flex items-start justify-between gap-4">
            <h1 className="min-w-0 text-3xl font-bold tracking-tight wrap-anywhere sm:text-4xl">{title}</h1>
            <DocumentMenu document={document} version={shown} />
          </div>
          <CompareBar versions={versions} choice={choice} />
        </header>
        {comparing && previous ? (
          <ChangesView before={previous} after={shown} title={title} />
        ) : (
          <PlainView version={shown} title={title} />
        )}
      </article>
    </div>
  );
}
