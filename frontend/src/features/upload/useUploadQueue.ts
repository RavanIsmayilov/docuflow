import { useState } from "react";
import type { DocumentSummary, DuplicateMatch, UploadOptions } from "@/api/types";
import { useWorkspaceApi } from "@/app/workspace";
import { useRefreshWorkspace } from "@/features/documents/mutations";

export type UploadState =
  | { status: "ready" }
  | { status: "sending" }
  | { status: "added"; documentId: string; warning?: string }
  | { status: "duplicate"; matches: DuplicateMatch[] }
  | { status: "rejected"; message: string };

export interface UploadItem {
  id: string;
  file: File;
  state: UploadState;
}

interface UploadSettings {
  target: DocumentSummary | undefined;
  tags: string[];
  pipelineId: string;
}

const toItem = (file: File): UploadItem => ({ id: crypto.randomUUID(), file, state: { status: "ready" } });

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "The upload did not finish.");

export function useUploadQueue(initialFiles: File[], { target, tags, pipelineId }: UploadSettings) {
  const api = useWorkspaceApi();
  const refresh = useRefreshWorkspace();
  const [items, setItems] = useState(() => initialFiles.map(toItem));

  function setState(id: string, state: UploadState) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, state } : item)));
  }

  async function startJob(versionId: string) {
    if (!pipelineId) return undefined;
    try {
      await api.jobs.create(versionId, pipelineId);
      return undefined;
    } catch (error) {
      return `Added, but processing did not start. ${messageOf(error)}`;
    }
  }

  async function send({ id, file }: UploadItem, options: UploadOptions) {
    setState(id, { status: "sending" });
    try {
      const outcome = await api.documents.upload(file, options);
      if (outcome.status === "created") {
        const warning = await startJob(outcome.version.id);
        setState(id, { status: "added", documentId: outcome.document_id, ...(warning ? { warning } : {}) });
      } else if (outcome.status === "decision_required") {
        setState(id, { status: "duplicate", matches: outcome.matches });
      } else {
        setState(id, { status: "rejected", message: outcome.error.message });
      }
    } catch (error) {
      setState(id, { status: "rejected", message: messageOf(error) });
    }
  }

  async function sendAll() {
    const options: UploadOptions = target
      ? { duplicate_action: "version", document_id: target.id }
      : { duplicate_action: "ask", tags };
    for (const item of items.filter(({ state }) => state.status === "ready")) await send(item, options);
    await refresh();
  }

  async function keepDuplicate(item: UploadItem) {
    await send(item, { duplicate_action: "new", tags });
    await refresh();
  }

  return {
    items,
    add: (files: File[]) => setItems((current) => (target ? files.slice(0, 1).map(toItem) : [...current, ...files.map(toItem)])),
    remove: (id: string) => setItems((current) => current.filter((item) => item.id !== id)),
    sendAll,
    keepDuplicate,
  };
}
