// When VITE_API_URL is an empty string (e.g. the Docker/nginx build), requests
// are made relative to the current origin and proxied to the backend.
const API_URL =
  import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

const TOKEN_KEY = 'quiz_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return data as T;
  const message = (data && (data as { error?: string }).error) || res.statusText;
  if (res.status === 401) setToken(null); // clear stale token so Protected redirects on next navigation
  throw new ApiError(message, res.status);
}
