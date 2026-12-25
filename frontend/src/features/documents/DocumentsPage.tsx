import { useInfiniteQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import clsx from "clsx";
import { documentsQuery } from "@/api/queries";
import { useWorkspace } from "@/app/workspace";
import { useUploadDialog } from "@/features/upload/uploadContext";
import { canProcess } from "@/lib/access";
import { Button } from "@/ui/Button";
import { LoadError, Notice } from "@/ui/Notice";
import { Skeleton } from "@/ui/Skeleton";
import { DocumentView } from "./DocumentView";
import { DocumentList } from "./list/DocumentList";

export function DocumentsPage() {
  const { id: workspaceId, role } = useWorkspace();
  const { documentId } = useParams({ strict: false });
  const query = useInfiniteQuery(documentsQuery(workspaceId));
  const upload = useUploadDialog();

  if (query.isError) return <LoadError error={query.error} onRetry={query.refetch} />;
  if (query.isPending) return <Skeleton rows={8} />;

  const documents = query.data.pages.flatMap(({ items }) => items);
  const selectedId = documentId ?? documents[0]?.id;

  if (!selectedId) {
    return (
      <Notice
        title="No documents yet"
        action={
          canProcess(role) && (
            <Button variant="primary" onClick={() => upload.open()}>
              Add documents
            </Button>
          )
        }
      >
        Add PDF, Word, Excel, text, CSV or JSON files. DocuFlow reads them and makes the text searchable.
      </Notice>
    );
  }

  return (
    <div className="grid gap-11 lg:grid-cols-[256px_minmax(0,1fr)]">
      <div className={clsx(documentId && "max-lg:hidden")}>
        <DocumentList query={query} documents={documents} selectedId={selectedId} />
      </div>
      <div className={clsx("min-w-0", !documentId && "max-lg:hidden")}>
        <DocumentView key={selectedId} documentId={selectedId} />
      </div>
    </div>
  );
}
