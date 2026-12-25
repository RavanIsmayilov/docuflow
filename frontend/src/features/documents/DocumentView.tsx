import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { documentQuery, versionsQuery } from "@/api/queries";
import { useWorkspace } from "@/app/workspace";
import { LoadError, Notice } from "@/ui/Notice";
import { Skeleton } from "@/ui/Skeleton";
import { DocumentAside } from "./aside/DocumentAside";
import { DocumentSheet } from "./sheet/DocumentSheet";
import { useVersionChoice } from "./useVersionChoice";
import { useRestoreDocument } from "./mutations";
import { Button } from "@/ui/Button";
import type { DocumentSummary, DocumentVersion } from "@/api/types";

export function DocumentView({ documentId }: { documentId: string }) {
  const { id: workspaceId } = useWorkspace();
  const document = useQuery(documentQuery(workspaceId, documentId));
  const deleted = Boolean(document.data?.deleted_at);
  const versions = useQuery({ ...versionsQuery(workspaceId, documentId), enabled: document.isSuccess && !deleted });
  const restore = useRestoreDocument();

  if (document.data && deleted) {
    return (
      <Notice
        title="This document is deleted"
        action={
          <Button busy={restore.isPending} onClick={() => restore.mutate(documentId)}>
            Restore
          </Button>
        }
      >
        It is kept for a while before it is removed for good.
      </Notice>
    );
  }
  if (document.error) return <LoadError error={document.error} onRetry={document.refetch} />;
  if (versions.error) return <LoadError error={versions.error} onRetry={versions.refetch} />;
  if (!document.data || !versions.data) return <Skeleton rows={10} />;
  return (
    <>
      <Link
        to="/$workspaceId/documents"
        params={{ workspaceId }}
        className="mb-4 inline-flex items-center gap-1.5 rounded-sm font-medium text-action lg:hidden"
      >
        <ArrowLeft aria-hidden className="size-4" /> All documents
      </Link>
      <LoadedDocument document={document.data} versions={versions.data.items} />
    </>
  );
}

interface LoadedDocumentProps {
  document: DocumentSummary;
  versions: DocumentVersion[];
}

function LoadedDocument({ document, versions }: LoadedDocumentProps) {
  const choice = useVersionChoice(document, versions);
  return (
    <div className="grid gap-11 xl:grid-cols-[minmax(0,1fr)_264px]">
      <DocumentSheet document={document} versions={versions} choice={choice} />
      <DocumentAside document={document} versions={versions} choice={choice} />
    </div>
  );
}
