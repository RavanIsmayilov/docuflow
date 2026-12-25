import { useQuery } from "@tanstack/react-query";
import { Navigate } from "@tanstack/react-router";
import { workspacesQuery } from "@/api/queries";
import { CreateWorkspaceForm } from "@/features/auth/CreateWorkspaceForm";
import { CenteredSheet } from "@/ui/CenteredSheet";
import { LoadError } from "@/ui/Notice";
import { recentWorkspace } from "./recentWorkspace";

export function Home() {
  const { data, error, refetch } = useQuery(workspacesQuery);
  if (error) return <LoadError error={error} onRetry={refetch} />;
  if (!data) return null;
  const recent = recentWorkspace.read();
  const workspace = data.items.find(({ id }) => id === recent) ?? data.items[0];
  if (workspace) {
    return <Navigate to="/$workspaceId/documents" params={{ workspaceId: workspace.id }} replace />;
  }
  return (
    <CenteredSheet title="Name your workspace" description="Documents, versions and people live in a workspace.">
      <CreateWorkspaceForm />
    </CenteredSheet>
  );
}
