import type { DocumentSummary, DocumentVersion } from "@/api/types";
import { useRefreshWhenProcessed } from "../useVersionJob";
import type { VersionChoice } from "../useVersionChoice";
import { Findings } from "./Findings";
import { ProcessingPanel } from "./ProcessingPanel";
import { TagsPanel } from "./TagsPanel";
import { VersionsPanel } from "./VersionsPanel";

interface DocumentAsideProps {
  document: DocumentSummary;
  versions: DocumentVersion[];
  choice: VersionChoice;
}

export function DocumentAside({ document, versions, choice }: DocumentAsideProps) {
  useRefreshWhenProcessed(choice.shown.id);
  return (
    <aside className="grid content-start gap-9 sm:max-xl:grid-cols-2">
      <VersionsPanel document={document} versions={versions} choice={choice} />
      <Findings version={choice.shown} />
      <TagsPanel key={document.tags.join()} document={document} />
      <ProcessingPanel version={choice.shown} />
    </aside>
  );
}
