import { useNavigate, useSearch } from "@tanstack/react-router";
import type { DocumentSummary, DocumentVersion } from "@/api/types";
import type { DocumentSearch } from "@/app/router";
import { useWorkspace } from "@/app/workspace";

export interface VersionChoice {
  shown: DocumentVersion;
  previous: DocumentVersion | undefined;
  comparing: boolean;
  choose: (search: DocumentSearch) => void;
}

export function useVersionChoice(document: DocumentSummary, versions: DocumentVersion[]): VersionChoice {
  const { id: workspaceId } = useWorkspace();
  const search = useSearch({ strict: false }) as DocumentSearch;
  const navigate = useNavigate();
  const find = (number: number) => versions.find((version) => version.number === number);
  const shown = find(search.version ?? document.current_version) ?? document.version;
  const previous = find(search.against ?? shown.number - 1);

  return {
    shown,
    previous,
    comparing: previous !== undefined && !search.plain,
    choose: (next) =>
      navigate({
        to: "/$workspaceId/documents/$documentId",
        params: { workspaceId, documentId: document.id },
        search: next,
        resetScroll: false,
      }),
  };
}
