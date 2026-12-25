import { createContext, use, useMemo } from "react";
import { workspaceApi } from "@/api/endpoints";
import type { Workspace } from "@/api/types";

export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace() {
  const workspace = use(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace needs a workspace route");
  return workspace;
}

export function useWorkspaceApi() {
  const { id } = useWorkspace();
  return useMemo(() => workspaceApi(id), [id]);
}
