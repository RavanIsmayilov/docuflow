import { session } from "./session";
import { send } from "./transport";
import type { Tokens } from "./types";

const BASE = "/api/v1";
const REFRESH_LOCK = "docuflow.refresh";

type Query = Record<string, string | number | boolean | undefined>;

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  json?: unknown;
  form?: FormData;
  query?: Query;
  signal?: AbortSignal;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

function buildUrl(path: string, query: Query = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const search = params.toString();
  return `${BASE}${path}${search ? `?${search}` : ""}`;
}

async function dispatch(path: string, options: RequestOptions, accessToken?: string) {
  const headers = new Headers();
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (options.json !== undefined) headers.set("Content-Type", "application/json");
  const body = options.json === undefined ? options.form : JSON.stringify(options.json);
  try {
    return await send(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body: body ?? null,
      signal: options.signal ?? null,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("offline", "The server did not answer. Check that it is running.", 0);
  }
}

async function toError(response: Response) {
  const payload = await response.json().catch(() => null);
  const detail = payload?.error;
  return new ApiError(
    detail?.code ?? "unexpected",
    detail?.message ?? "The server did not answer as expected. Try again.",
    response.status,
  );
}

function refresh(staleToken: string) {
  return navigator.locks.request(REFRESH_LOCK, async () => {
    const current = session.read();
    if (!current) return null;
    if (current.access_token !== staleToken) return current.access_token;
    const response = await dispatch("/auth/refresh", {
      method: "POST",
      json: { refresh_token: current.refresh_token },
    });
    if (response.status === 401) {
      session.clear();
      return null;
    }
    if (!response.ok) throw await toError(response);
    const tokens = (await response.json()) as Tokens;
    session.write(tokens);
    return tokens.access_token;
  });
}

async function call(path: string, options: RequestOptions = {}) {
  const token = session.read()?.access_token;
  let response = await dispatch(path, options, token);
  if (response.status === 401 && token) {
    const renewed = await refresh(token);
    if (renewed) response = await dispatch(path, options, renewed);
  }
  if (!response.ok) throw await toError(response);
  return response;
}

export async function requestJson<T>(path: string, options?: RequestOptions): Promise<T> {
  const response = await call(path, options);
  return (await response.json()) as T;
}

export async function requestData<T>(path: string, options?: RequestOptions): Promise<T> {
  const { data } = await requestJson<{ data: T }>(path, options);
  return data;
}

export async function requestText(path: string, options?: RequestOptions) {
  return (await call(path, options)).text();
}

export async function requestBlob(path: string, options?: RequestOptions) {
  return (await call(path, options)).blob();
}

export async function requestNothing(path: string, options?: RequestOptions) {
  await call(path, options);
}
