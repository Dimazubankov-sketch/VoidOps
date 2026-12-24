import { online } from "./session";
export class ApiError extends Error {
  constructor(
    public code: string,
    public status = 400,
    public details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}
export function qs(values: Record<string, unknown>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v != null) q.set(k, String(v));
  return "?" + q;
}
const call =
  (method: string) =>
  async <T = unknown>(path: string, body?: unknown, options?: { headers: Record<string, string> }): Promise<T> => {
    if (!online) return (await import("./preview")).handle(method, path, body) as Promise<T>;
    const res = await fetch(path, {
      method,
      headers: {
        Authorization: "Bearer " + sessionStorage.access,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...options?.headers,
      },
      body: body instanceof File ? body : JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new ApiError(err.code, res.status, err.details);
    }
    return path.startsWith("/api/mail/attachments/") ? ((await res.blob()) as T) : res.json();
  };
export const api = { get: call("GET"), post: call("POST"), put: call("PUT"), patch: call("PATCH"), delete: call("DELETE") };
