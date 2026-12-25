import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { authApi } from "@/api/endpoints";
import { workspacesQuery } from "@/api/queries";
import { session } from "@/api/session";
import { useWorkspace } from "@/app/workspace";
import { CreateWorkspaceForm } from "@/features/auth/CreateWorkspaceForm";
import { Dialog } from "@/ui/Dialog";
import { Menu, MenuDivider, MenuItem } from "@/ui/Menu";

export function WorkspaceMenu() {
  const { id: workspaceId, name, role } = useWorkspace();
  const { data } = useQuery(workspacesQuery);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);

  async function signOut() {
    await authApi.logout().catch(() => undefined);
    session.clear();
    queryClient.clear();
    navigate({ to: "/" });
  }

  return (
    <>
      <Menu
        align="end"
        trigger={
          <button type="button" className="flex min-w-0 items-center gap-1.5 rounded-full px-2 py-1.5 hover:bg-sheet">
            <span className="truncate font-medium">{name}</span>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
          </button>
        }
      >
        {data?.items.map((workspace) => (
          <MenuItem
            key={workspace.id}
            onSelect={() => navigate({ to: "/$workspaceId/documents", params: { workspaceId: workspace.id } })}
          >
            {workspace.name}
            {workspace.id === workspaceId && <Check aria-label="Open now" className="size-4 text-action" />}
          </MenuItem>
        ))}
        <MenuItem onSelect={() => setCreating(true)}>New workspace…</MenuItem>
        <MenuDivider />
        {role === "owner" && (
          <MenuItem onSelect={() => navigate({ to: "/$workspaceId/activity", params: { workspaceId } })}>
            People and activity
          </MenuItem>
        )}
        <MenuItem onSelect={signOut}>Sign out</MenuItem>
      </Menu>
      <Dialog title="New workspace" open={creating} onOpenChange={setCreating}>
        <CreateWorkspaceForm onCreated={() => setCreating(false)} />
      </Dialog>
    </>
  );
}
