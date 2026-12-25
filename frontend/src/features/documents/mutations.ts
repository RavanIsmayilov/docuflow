import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { workspaceKey } from "@/api/queries";
import type { DocumentSummary, DocumentVersion } from "@/api/types";
import { useWorkspace, useWorkspaceApi } from "@/app/workspace";
import { saveBlob } from "@/lib/download";
import { showToast } from "@/ui/toast";

export function useRefreshWorkspace() {
  const { id } = useWorkspace();
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: workspaceKey(id) });
}

export function useRestoreDocument() {
  const api = useWorkspaceApi();
  const refresh = useRefreshWorkspace();
  return useMutation({ mutationFn: api.documents.restore, onSuccess: refresh });
}

export function useDeleteDocument() {
  const api = useWorkspaceApi();
  const { id: workspaceId } = useWorkspace();
  const refresh = useRefreshWorkspace();
  const restore = useRestoreDocument();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: ({ id }: DocumentSummary) => api.documents.remove(id),
    onSuccess: async (_, { id, filename }) => {
      await navigate({ to: "/$workspaceId/documents", params: { workspaceId } });
      await refresh();
      showToast(`Deleted ${filename}`, { action: { label: "Undo", run: () => restore.mutate(id) } });
    },
  });
}

export function useRestoreVersion(documentId: string) {
  const api = useWorkspaceApi();
  const refresh = useRefreshWorkspace();
  return useMutation({
    mutationFn: async ({ version, pipelineId }: { version: DocumentVersion; pipelineId: string | undefined }) => {
      const restored = await api.documents.restoreVersion(documentId, version.number);
      if (pipelineId) await api.jobs.create(restored.id, pipelineId);
      return restored;
    },
    onSuccess: async (restored, { version }) => {
      await refresh();
      showToast(`Version ${version.number} is back as version ${restored.number}`);
    },
  });
}

export function useSetTags(documentId: string) {
  const api = useWorkspaceApi();
  const refresh = useRefreshWorkspace();
  return useMutation({ mutationFn: (tags: string[]) => api.documents.setTags(documentId, tags), onSuccess: refresh });
}

export function useDownload(documentId: string) {
  const api = useWorkspaceApi();
  return useMutation({
    mutationFn: ({ number }: DocumentVersion) => api.documents.download(documentId, number),
    onSuccess: (blob, { original_filename }) => saveBlob(blob, original_filename),
  });
}

export function useJobActions() {
  const { jobs } = useWorkspaceApi();
  const refresh = useRefreshWorkspace();
  return {
    create: useMutation({
      mutationFn: ({ versionId, pipelineId }: { versionId: string; pipelineId: string }) =>
        jobs.create(versionId, pipelineId),
      onSuccess: refresh,
    }),
    cancel: useMutation({ mutationFn: jobs.cancel, onSuccess: refresh }),
    retry: useMutation({ mutationFn: jobs.retry, onSuccess: refresh }),
  };
}
