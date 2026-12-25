import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { pipelinesQuery, tagsQuery } from "@/api/queries";
import type { Extension, Pipeline, SearchFilters, SearchSort } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { capitalize, FORMAT_NAMES } from "@/lib/format";
import { Select, type Option } from "@/ui/Select";

const FORMATS: Option<Extension | "">[] = [
  { value: "", label: "Any format" },
  ...(Object.entries(FORMAT_NAMES) as [Extension, string][]).map(([value, label]) => ({ value, label })),
];

const SORTS: Option<SearchSort>[] = [
  { value: "relevance", label: "Best match" },
  { value: "uploaded_desc", label: "Newest first" },
  { value: "uploaded_asc", label: "Oldest first" },
  { value: "filename", label: "By name" },
];

function ruleLabels(pipelines: Pipeline[] = []) {
  const labels = pipelines.flatMap(({ steps }) => steps.flatMap(({ config }) => config.rules?.map(({ label }) => label) ?? []));
  return [...new Set(labels)].sort();
}

function toOptions(any: string, values: string[], selected: string | undefined, format = (value: string) => value) {
  const all = selected && !values.includes(selected) ? [...values, selected] : values;
  return [{ value: "", label: any }, ...all.map((value) => ({ value, label: format(value) }))];
}

export function SearchFilterBar({ filters }: { filters: SearchFilters }) {
  const { id: workspaceId } = useWorkspace();
  const { data: tags } = useQuery(tagsQuery(workspaceId));
  const { data: pipelines } = useQuery(pipelinesQuery(workspaceId));
  const navigate = useNavigate({ from: "/$workspaceId/search" });

  function change(next: Partial<Record<keyof SearchFilters, string>>) {
    const cleaned = Object.fromEntries(Object.entries(next).map(([key, value]) => [key, value || undefined]));
    navigate({ search: { ...filters, ...cleaned }, replace: true });
  }

  return (
    <div className="mb-6 flex flex-wrap gap-2.5">
      <Select label="Format" value={filters.type ?? ""} options={FORMATS} onChange={(type) => change({ type })} />
      <Select
        label="Type"
        value={filters.classification ?? ""}
        options={toOptions("Any type", ruleLabels(pipelines?.items), filters.classification, capitalize)}
        onChange={(classification) => change({ classification })}
      />
      <Select
        label="Tag"
        value={filters.tag ?? ""}
        options={toOptions("Any tag", tags?.tags ?? [], filters.tag)}
        onChange={(tag) => change({ tag })}
      />
      <Select label="Order" value={filters.sort ?? "relevance"} options={SORTS} onChange={(sort) => change({ sort })} />
    </div>
  );
}
