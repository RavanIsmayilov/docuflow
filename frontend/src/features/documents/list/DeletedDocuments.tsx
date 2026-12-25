import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { documentsQuery } from "@/api/queries";
import { useWorkspace } from "@/app/workspace";
import { canManage } from "@/lib/access";
import { documentTitle } from "@/lib/format";
import { Button } from "@/ui/Button";
import { LoadMore } from "@/ui/LoadMore";
import { useRestoreDocument } from "../mutations";

export function DeletedDocuments() {
  const { id: workspaceId, role } = useWorkspace();
  const [expanded, setExpanded] = useState(false);
  const query = useInfiniteQuery(documentsQuery(workspaceId, true));
  const restore = useRestoreDocument();
  const total = query.data?.pages[0]?.total ?? 0;
  if (!total) return null;

  return (
    <section className="mt-6 border-t border-line pt-4">
      <button
        type="button"
        aria-expanded={expanded}
        className="flex items-center gap-1 rounded-sm text-muted hover:text-ink"
        onClick={() => setExpanded(!expanded)}
      >
        <ChevronRight aria-hidden className={expanded ? "size-4 rotate-90" : "size-4"} />
        Deleted ({total})
      </button>
      {expanded && (
        <ul className="mt-2">
          {query.data?.pages.flatMap(({ items }) =>
            items.map(({ id, filename }) => (
              <li key={id} className="flex items-center justify-between gap-3 py-1.5">
                <span className="truncate">{documentTitle(filename)}</span>
                {canManage(role) && (
                  <Button variant="link" busy={restore.isPending} onClick={() => restore.mutate(id)}>
                    Restore
                  </Button>
                )}
              </li>
            )),
          )}
        </ul>
      )}
      {expanded && <LoadMore query={query} />}
    </section>
  );
}
