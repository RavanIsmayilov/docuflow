import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { auditQuery, membersQuery } from "@/api/queries";
import { useWorkspace } from "@/app/workspace";
import { capitalize } from "@/lib/format";
import { LoadMore } from "@/ui/LoadMore";
import { LoadError, Notice } from "@/ui/Notice";
import { PageHeader, Sheet } from "@/ui/PageHeader";
import { Skeleton } from "@/ui/Skeleton";
import { ActivityRow } from "./ActivityRow";

export function ActivityPage() {
  const { id: workspaceId, role } = useWorkspace();
  const allowed = role === "owner";
  const members = useQuery({ ...membersQuery(workspaceId), enabled: allowed });
  const query = useInfiniteQuery({ ...auditQuery(workspaceId), enabled: allowed });

  if (!allowed) return <Notice title="Only owners can see this">Ask an owner of this workspace for access.</Notice>;
  const failed = [members, query].find(({ error }) => error);
  if (failed?.error) return <LoadError error={failed.error} onRetry={failed.refetch} />;
  if (!members.data || !query.data) return <Skeleton rows={8} />;

  const people = members.data.items;
  const names = new Map(people.map(({ user_id, email }) => [user_id, email]));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="People and activity" />
      <Sheet>
        <ul className="divide-y divide-line">
          {people.map(({ user_id, email, role: memberRole }) => (
            <li key={user_id} className="flex justify-between gap-4 py-3">
              <span className="truncate font-semibold">{email}</span>
              <span className="text-muted">{capitalize(memberRole)}</span>
            </li>
          ))}
        </ul>
      </Sheet>
      <h2 className="mt-12 mb-4 text-2xl font-bold tracking-tight">What happened</h2>
      <Sheet>
        <ol className="divide-y divide-line">
          {query.data.pages.flatMap(({ items }) =>
            items.map((entry) => (
              <ActivityRow key={entry.id} entry={entry} actor={entry.actor_id ? names.get(entry.actor_id) : undefined} />
            )),
          )}
        </ol>
        <LoadMore query={query} />
      </Sheet>
    </div>
  );
}
