import { Link } from "@tanstack/react-router";
import { useWorkspace } from "@/app/workspace";

const LINKS = [
  { to: "/$workspaceId/documents", label: "Documents" },
  { to: "/$workspaceId/jobs", label: "Processing" },
  { to: "/$workspaceId/pipelines", label: "Pipelines" },
] as const;

export function MainNav() {
  const { id: workspaceId } = useWorkspace();
  return (
    <nav aria-label="Main" className="flex gap-5">
      {LINKS.map(({ to, label }) => (
        <Link
          key={to}
          to={to}
          params={{ workspaceId }}
          className="rounded-sm py-1 text-muted transition-colors hover:text-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
