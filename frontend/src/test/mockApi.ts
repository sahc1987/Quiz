// A tiny fake backend for component tests. Routes are keyed "METHOD /path"
// (optionally with the query string). Handlers return a body, or reply(status, body).

export interface ApiCall {
  method: string;
  path: string;
  search: string;
  body: unknown;
  headers: Record<string, string>;
}

interface Reply {
  __reply: true;
  status: number;
  body: unknown;
}

type Handler = unknown | ((call: ApiCall) => unknown);

export const reply = (status: number, body: unknown = null): Reply => ({ __reply: true, status, body });

export function mockApi(routes: Record<string, Handler>) {
  const calls: ApiCall[] = [];
  const fetchMock = jest.fn(async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = init.method ?? 'GET';
    const call: ApiCall = {
      method,
      path: url.pathname,
      search: url.search,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      headers: (init.headers ?? {}) as Record<string, string>,
    };
    calls.push(call);

    const key = `${method} ${url.pathname}`;
    const handler = routes[`${key}${url.search}`] ?? routes[key];
    let out: unknown = handler === undefined ? reply(404, { error: `Not mocked: ${key}` }) : handler;
    if (typeof out === 'function') out = await (out as (c: ApiCall) => unknown)(call);
    const { status, body } =
      out && typeof out === 'object' && '__reply' in out ? (out as Reply) : { status: 200, body: out };
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: String(status),
      json: async () => body,
    } as Response;
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;

  return {
    calls,
    fetchMock,
    /** Calls matching "METHOD /path". */
    callsTo: (key: string) => calls.filter((c) => `${c.method} ${c.path}` === key),
  };
}
