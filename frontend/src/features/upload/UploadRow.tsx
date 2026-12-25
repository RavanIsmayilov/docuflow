import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useWorkspace } from "@/app/workspace";
import { documentTitle, formatSize } from "@/lib/format";
import { Button, buttonClass } from "@/ui/Button";
import { StepMark } from "@/ui/StepMark";
import type { UploadItem } from "./useUploadQueue";

interface UploadRowProps {
  item: UploadItem;
  onRemove: () => void;
  onKeep: () => void;
  onClose: () => void;
}

const MARKS = { ready: "waiting", sending: "running", added: "done", duplicate: "waiting", rejected: "failed" } as const;

export function UploadRow({ item, onRemove, onKeep, onClose }: UploadRowProps) {
  const { file, state } = item;
  const settled = state.status !== "sending" && state.status !== "added";
  return (
    <li className="grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-3">
      <StepMark state={MARKS[state.status]} />
      <span className="truncate font-medium">{file.name}</span>
      {settled ? (
        <button
          type="button"
          aria-label={`Leave out ${file.name}`}
          className="grid size-7 place-items-center rounded-full text-muted hover:bg-paper hover:text-ink"
          onClick={onRemove}
        >
          <X aria-hidden className="size-4" />
        </button>
      ) : (
        <span className="text-sm text-muted">{formatSize(file.size)}</span>
      )}
      <div className="col-start-2 col-end-4 text-sm">
        <UploadDetail item={item} onKeep={onKeep} onClose={onClose} />
      </div>
    </li>
  );
}

function UploadDetail({ item: { state }, onKeep, onClose }: Pick<UploadRowProps, "item" | "onKeep" | "onClose">) {
  const { id: workspaceId } = useWorkspace();
  if (state.status === "rejected") return <p className="text-alarm">{state.message}</p>;
  if (state.status === "added") return state.warning ? <p className="text-alarm">{state.warning}</p> : null;
  if (state.status !== "duplicate") return null;
  const [match] = state.matches;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span>You already have this exact file{match && `: ${documentTitle(match.filename)}, version ${match.version}`}.</span>
      {match && (
        <Link
          to="/$workspaceId/documents/$documentId"
          params={{ workspaceId, documentId: match.document_id }}
          className={buttonClass("link")}
          onClick={onClose}
        >
          Open it
        </Link>
      )}
      <Button variant="link" onClick={onKeep}>
        Add a copy
      </Button>
    </div>
  );
}
