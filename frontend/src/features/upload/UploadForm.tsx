import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { pipelinesQuery } from "@/api/queries";
import type { DocumentSummary } from "@/api/types";
import { useWorkspace } from "@/app/workspace";
import { plural } from "@/lib/format";
import { Button } from "@/ui/Button";
import { Select } from "@/ui/Select";
import { TagInput } from "@/ui/TagInput";
import { DropArea } from "./DropArea";
import { UploadRow } from "./UploadRow";
import { useUploadQueue } from "./useUploadQueue";

interface UploadFormProps {
  target: DocumentSummary | undefined;
  initialFiles: File[];
  onClose: () => void;
}

const SKIP = "skip";

export function UploadForm({ target, initialFiles, onClose }: UploadFormProps) {
  const { id: workspaceId } = useWorkspace();
  const navigate = useNavigate();
  const { data } = useQuery(pipelinesQuery(workspaceId));
  const pipelines = data?.items.filter(({ enabled }) => enabled) ?? [];
  const [choice, setChoice] = useState<string>();
  const [tags, setTags] = useState<string[]>([]);
  const selected = choice ?? pipelines[0]?.id ?? SKIP;
  const queue = useUploadQueue(initialFiles, { target, tags, pipelineId: selected === SKIP ? "" : selected });

  const ready = queue.items.filter(({ state }) => state.status === "ready").length;
  const sending = queue.items.some(({ state }) => state.status === "sending");
  const added = queue.items.flatMap(({ state }) => (state.status === "added" ? [state.documentId] : []));

  function openLatest() {
    onClose();
    const documentId = added.at(-1);
    if (documentId) navigate({ to: "/$workspaceId/documents/$documentId", params: { workspaceId, documentId } });
  }

  return (
    <div className="space-y-6">
      {!sending && added.length === 0 && <DropArea multiple={!target} onFiles={queue.add} />}
      {queue.items.length > 0 && (
        <ul aria-label="Files" className="border-t border-line">
          {queue.items.map((item) => (
            <UploadRow
              key={item.id}
              item={item}
              onRemove={() => queue.remove(item.id)}
              onKeep={() => queue.keepDuplicate(item)}
              onClose={onClose}
            />
          ))}
        </ul>
      )}
      {ready > 0 && !sending && (
        <>
          {!target && <TagInput label="Tags for these files" tags={tags} onChange={setTags} />}
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold">Process with</span>
            <Select
              label="Pipeline"
              value={selected}
              options={[...pipelines.map(({ id, name }) => ({ value: id, label: name })), { value: SKIP, label: "Nothing, just store" }]}
              onChange={setChoice}
            />
          </div>
        </>
      )}
      <div className="flex justify-end gap-3">
        {ready > 0 || sending || added.length === 0 ? (
          <Button variant="primary" busy={sending} disabled={ready === 0} onClick={queue.sendAll}>
            {sending ? "Adding…" : ready > 0 ? `Add ${plural(ready, "file")}` : "Add files"}
          </Button>
        ) : (
          <Button variant="primary" onClick={openLatest}>
            Open {added.length === 1 ? "the document" : "the last one"}
          </Button>
        )}
      </div>
    </div>
  );
}
