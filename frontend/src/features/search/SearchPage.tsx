import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { searchQuery } from "@/api/queries";
import { useWorkspace } from "@/app/workspace";
import { plural } from "@/lib/format";
import { LoadError, Notice } from "@/ui/Notice";
import { LoadMore } from "@/ui/LoadMore";
import { PageHeader, Sheet } from "@/ui/PageHeader";
import { Skeleton } from "@/ui/Skeleton";
import { SearchFilterBar } from "./SearchFilterBar";
import { SearchResult } from "./SearchResult";

export function SearchPage() {
  const { id: workspaceId } = useWorkspace();
  const filters = useSearch({ from: "/$workspaceId/search" });
  const query = useInfiniteQuery({ ...searchQuery(workspaceId, filters), placeholderData: keepPreviousData });
  const hits = query.data?.pages.flatMap(({ items }) => items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={filters.q ? `“${filters.q}”` : "Search"} />
      <SearchFilterBar filters={filters} />
      {query.error && <LoadError error={query.error} onRetry={query.refetch} />}
      {query.isPending && <Skeleton />}
      {query.isSuccess && total === 0 && (
        <Notice title="Nothing found">Try fewer words, or remove a filter. Only processed documents are searched.</Notice>
      )}
      {total > 0 && (
        <>
          <p role="status" className="mb-3 text-muted">
            {plural(total, "document")}
          </p>
          <Sheet>
            <ol className="divide-y divide-line">
              {hits.map((hit) => (
                <SearchResult key={hit.document.id} hit={hit} />
              ))}
            </ol>
            <LoadMore query={query} />
          </Sheet>
        </>
      )}
    </div>
  );
}
