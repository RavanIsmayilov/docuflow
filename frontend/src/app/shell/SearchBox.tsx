import { useNavigate, useSearch } from "@tanstack/react-router";
import clsx from "clsx";
import { Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useWorkspace } from "@/app/workspace";

export function SearchBox({ className }: { className?: string }) {
  const { q = "" } = useSearch({ strict: false }) as { q?: string };
  return <SearchForm key={q} initial={q} className={className} />;
}

function SearchForm({ initial, className }: { initial: string; className?: string | undefined }) {
  const { id: workspaceId } = useWorkspace();
  const navigate = useNavigate();
  const [query, setQuery] = useState(initial);

  function submit(event: FormEvent) {
    event.preventDefault();
    navigate({
      to: "/$workspaceId/search",
      params: { workspaceId },
      search: (previous) => ({ ...previous, q: query.trim() || undefined }),
    });
  }

  return (
    <form role="search" onSubmit={submit} className={clsx("relative", className)}>
      <Search aria-hidden className="pointer-events-none absolute top-3 left-4 size-4.5 text-muted" />
      <input
        type="search"
        name="q"
        value={query}
        maxLength={500}
        aria-label="Search inside every document"
        placeholder="Search inside every document"
        className="h-10.5 w-full rounded-full bg-sheet pr-4 pl-11 shadow-card outline-none placeholder:text-muted focus:shadow-[0_0_0_2px_var(--color-action)]"
        onChange={(event) => setQuery(event.target.value)}
      />
    </form>
  );
}
