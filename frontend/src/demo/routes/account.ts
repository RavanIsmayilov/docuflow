import type { Tokens, Workspace } from "@/api/types";
import { db, DEMO_USER, record } from "../db";
import { paginate, route } from "../http";

export const DEMO_TOKENS: Tokens = { access_token: "demo", refresh_token: "demo" };

export function registerAccountRoutes() {
  route("POST", "/auth/register", () => DEMO_USER);
  route("POST", "/auth/login", () => DEMO_TOKENS);
  route("POST", "/auth/refresh", () => DEMO_TOKENS);
  route("POST", "/auth/logout", () => undefined);
  route("GET", "/auth/me", () => DEMO_USER);
  route("GET", "/workspaces", ({ query }) => paginate(db.workspaces, query));
  route("POST", "/workspaces", ({ json }) => {
    const workspace: Workspace = { id: crypto.randomUUID(), name: json<{ name: string }>().name, role: "owner" };
    db.workspaces.push(workspace);
    record(workspace.id, "workspace.created", workspace.id);
    return workspace;
  });
  route("GET", "/workspaces/:workspace/members", ({ query }) =>
    paginate([{ user_id: DEMO_USER.id, email: DEMO_USER.email, role: "owner" }], query),
  );
  route("GET", "/workspaces/:workspace/audit-logs", ({ params, query }) =>
    paginate(
      db.audit.filter(({ workspace_id }) => workspace_id === params.workspace),
      query,
    ),
  );
}
