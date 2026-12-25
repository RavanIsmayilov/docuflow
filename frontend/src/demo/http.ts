export interface DemoRequest {
  params: Record<string, string>;
  query: URLSearchParams;
  json: <T>() => T;
  form: FormData | null;
}

export type Handler = (request: DemoRequest) => unknown;

interface Route {
  method: string;
  pattern: RegExp;
  handler: Handler;
}

export class DemoError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const routes: Route[] = [];
const PREFIX = "/api/v1";

export function route(method: string, path: string, handler: Handler) {
  const pattern = new RegExp(`^${PREFIX}${path.replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`);
  routes.push({ method, pattern, handler });
}

export function paginate<T>(items: T[], query: URLSearchParams) {
  const limit = Number(query.get("limit") ?? 20);
  const offset = Number(query.get("offset") ?? 0);
  return { items: items.slice(offset, offset + limit), total: items.length, limit, offset };
}

export function required<T>(value: T | null | undefined, name: string): T {
  if (value === null || value === undefined) throw new DemoError("not_found", `${name} was not found.`, 404);
  return value;
}

function toResponse(result: unknown) {
  if (result === undefined) return new Response(null, { status: 204 });
  if (result instanceof Blob || typeof result === "string") return new Response(result);
  return Response.json(result);
}

export async function handle(path: string, init: RequestInit) {
  const url = new URL(path, location.origin);
  for (const { method, pattern, handler } of routes) {
    const match = method === init.method ? pattern.exec(url.pathname) : null;
    if (!match) continue;
    try {
      return toResponse(
        await handler({
          params: match.groups ?? {},
          query: url.searchParams,
          json: <T>() => JSON.parse(String(init.body)) as T,
          form: init.body instanceof FormData ? init.body : null,
        }),
      );
    } catch (error) {
      if (!(error instanceof DemoError)) throw error;
      return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
    }
  }
  return Response.json({ error: { code: "not_found", message: "Not found." } }, { status: 404 });
}
