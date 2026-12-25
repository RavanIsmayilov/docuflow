import { useQuery } from "@tanstack/react-query";
import { Outlet, useParams } from "@tanstack/react-router";
import { useEffect } from "react";
import { workspacesQuery } from "@/api/queries";
import { UploadProvider } from "@/features/upload/UploadProvider";
import { LoadError } from "@/ui/Notice";
import { NotFound } from "./NotFound";
import { recentWorkspace } from "./recentWorkspace";
import { TopBar } from "./shell/TopBar";
import { WorkspaceContext } from "./workspace";

export function WorkspaceLayout() {
  const { workspaceId } = useParams({ from: "/$workspaceId" });
  const { data, error, refetch } = useQuery(workspacesQuery);
  const workspace = data?.items.find(({ id }) => id === workspaceId);

  useEffect(() => {
    if (workspace) recentWorkspace.write(workspace.id);
  }, [workspace]);

  if (error) return <LoadError error={error} onRetry={refetch} />;
  if (!data) return null;
  if (!workspace) return <NotFound />;

  return (
    <WorkspaceContext value={workspace}>
      <UploadProvider key={workspace.id}>
        <TopBar />
        <main className="mx-auto max-w-[1520px] px-5 pt-4 pb-20 sm:px-12">
          <Outlet />
        </main>
      </UploadProvider>
    </WorkspaceContext>
  );
}
