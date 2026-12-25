import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useWorkspace } from "@/app/workspace";
import { useUploadDialog } from "@/features/upload/uploadContext";
import { canProcess } from "@/lib/access";
import { Button } from "@/ui/Button";
import { MainNav } from "./MainNav";
import { SearchBox } from "./SearchBox";
import { WorkspaceMenu } from "./WorkspaceMenu";

export function TopBar() {
  const { id, role } = useWorkspace();
  const { open } = useUploadDialog();
  return (
    <header className="mx-auto flex max-w-[1520px] flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4 sm:px-12">
      <Link
        to="/$workspaceId/documents"
        params={{ workspaceId: id }}
        className="rounded-sm text-xl font-bold tracking-tight"
      >
        DocuFlow
      </Link>
      <div className="order-last w-full sm:order-none sm:w-auto">
        <MainNav />
      </div>
      <SearchBox className="order-last w-full lg:order-none lg:w-auto lg:max-w-md lg:flex-1" />
      <div className="ml-auto flex min-w-0 items-center gap-3">
        <WorkspaceMenu />
        {canProcess(role) && (
          <Button variant="primary" aria-label="Add documents" onClick={() => open()} className="max-sm:px-3">
            <Plus aria-hidden className="size-5 sm:hidden" />
            <span className="max-sm:hidden">Add documents</span>
          </Button>
        )}
      </div>
    </header>
  );
}
