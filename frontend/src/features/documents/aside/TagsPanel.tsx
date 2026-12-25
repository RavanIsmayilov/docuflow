import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { DocumentSummary } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { canManage } from "@/lib/access";
import { Button } from "@/ui/Button";
import { TagInput } from "@/ui/TagInput";
import { useSetTags } from "../mutations";
import { Panel } from "./Panel";

export function TagsPanel({ document }: { document: DocumentSummary }) {
  const { id: workspaceId, role } = useWorkspace();
  const [draft, setDraft] = useState<string[] | null>(null);
  const save = useSetTags(document.id);
  const editable = canManage(role);

  if (draft) {
    return (
      <section className="space-y-3">
        <TagInput label="Tags" tags={draft} onChange={setDraft} autoFocus />
        <div className="flex gap-5">
          <Button variant="link" busy={save.isPending} onClick={() => save.mutate(draft, { onSuccess: () => setDraft(null) })}>
            Save tags
          </Button>
          <Button variant="link" onClick={() => setDraft(null)}>
            Cancel
          </Button>
        </div>
      </section>
    );
  }
  if (!editable && document.tags.length === 0) return null;
  return (
    <Panel
      title="Tags"
      action={
        editable && (
          <Button variant="link" onClick={() => setDraft(document.tags)}>
            {document.tags.length > 0 ? "Edit" : "Add"}
          </Button>
        )
      }
    >
      <ul className="flex flex-wrap gap-1.5">
        {document.tags.map((tag) => (
          <li key={tag}>
            <Link
              to="/$workspaceId/search"
              params={{ workspaceId }}
              search={{ tag }}
              className="block rounded-md bg-sheet px-2.5 py-1 shadow-card hover:bg-action-wash"
            >
              {tag}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
