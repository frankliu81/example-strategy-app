import type { GetPath, GetResponse } from '@app/api-client';
import { useEffect, useState } from 'react';

/** Mock mode: `VITE_MOCK=true` (pnpm dev:mock in a module) or `?mock` in the page URL. */
export function isMockMode(): boolean {
  return import.meta.env.VITE_MOCK === 'true' || new URLSearchParams(location.search).has('mock');
}

/** `/api/macro/summary` → the module's `mocks/summary.json`. */
export function findMock(path: string, mocks: Record<string, unknown>): unknown {
  const name = path.split('/').pop();
  const key = Object.keys(mocks).find((k) => k.endsWith(`/mocks/${name}.json`));
  if (!key) throw new Error(`No mock for ${path}: add mocks/${name}.json`);
  return mocks[key];
}

type TokenGetter = () => string | undefined;
const TOKEN_GETTER = '__appAccessToken__';

/**
 * The shell registers how to read the logged-in user's access token; every module's `useApi`
 * sends it. Global on purpose: each module bundles its own copy of this SDK.
 */
export function setAccessTokenGetter(get: TokenGetter): void {
  (globalThis as Record<string, unknown>)[TOKEN_GETTER] = get;
}

function authHeaders(): Record<string, string> {
  const get = (globalThis as Record<string, unknown>)[TOKEN_GETTER] as TokenGetter | undefined;
  const token = get?.();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// What the API last answered, so a page can show it while asking again (performance.md).
// In memory only: a reload, a closed tab or signing out drops it; nothing of mine reaches the disk.
// Global on purpose, like the token getter: a save in one module must empty every module's copy.
const ANSWERS = '__appAnswers__';
const REMEMBERED = 100;

function answers(): { of: Map<string, unknown>; writes: number } {
  const g = globalThis as Record<string, unknown>;
  return (g[ANSWERS] ??= { of: new Map(), writes: 0 }) as { of: Map<string, unknown>; writes: number };
}

/** Whose answer it is: the login's `sub`, so another user on this tab never sees it. */
function who(): string {
  const get = (globalThis as Record<string, unknown>)[TOKEN_GETTER] as TokenGetter | undefined;
  const token = get?.() ?? '';
  try {
    return String((JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub: string }).sub);
  } catch {
    return token;
  }
}

const answerKey = (url: string) => `${who()} ${url}`;

/** Forget every remembered answer: call this after any write (PUT/POST/DELETE), so no page shows what was there
 * before it. */
export function forgetApi(): void {
  const kept = answers();
  kept.of.clear();
  kept.writes += 1; // a read already on its way may carry what was there before
}

/** The last answer to this GET in this tab, to show until the new one arrives. */
export function peekApi<P extends GetPath>(path: P): GetResponse<P> | undefined {
  if (isMockMode()) return undefined;
  return answers().of.get(answerKey(path)) as GetResponse<P> | undefined;
}

interface ApiState<T> {
  data?: T;
  error?: Error;
}

/** One GET, remembered unless something was written while it was on its way. */
function get<T>(url: string): Promise<T> {
  const key = answerKey(url);
  const kept = answers();
  const asked = kept.writes;
  return fetch(url, { headers: authHeaders() }).then(async (r) => {
    if (!r.ok) {
      kept.of.delete(key);
      throw new Error(`${r.status} ${r.statusText} from ${url}`);
    }
    const body = (await r.json()) as T;
    if (asked === kept.writes) {
      if (kept.of.size >= REMEMBERED) kept.of.clear();
      kept.of.set(key, body);
    }
    return body;
  });
}

/**
 * GET a backend path, or read it from the module's mocks in mock mode. Typed from the
 * generated API client: the path must exist and the response type follows the backend.
 * Pass `import.meta.glob('../mocks/*.json', { eager: true, import: 'default' })` as `mocks`.
 * `keep` starts from this tab's last answer and replaces it when the new one arrives.
 */
export function useApi<P extends GetPath>(
  path: P,
  mocks: Record<string, unknown>,
  { keep = false }: { keep?: boolean } = {},
): ApiState<GetResponse<P>> {
  type T = GetResponse<P>;
  const [state, setState] = useState<ApiState<T>>(() => (keep ? { data: peekApi(path) } : {}));
  useEffect(() => {
    const load = isMockMode() ? Promise.resolve().then(() => findMock(path, mocks) as T) : get<T>(path);
    load.then((data) => setState({ data }), (error: Error) => setState({ error }));
  }, [path, mocks]);
  return state;
}

/**
 * Mock-first (TC-016): for an endpoint the backend doesn't have yet. Always reads the module's
 * `mocks/[last path segment].json`, so the mock file is the contract. When the endpoint ships,
 * switch to `useApi`; the generated types then check the backend matches.
 */
export function useDraftApi<T>(path: `/api/${string}`, mocks: Record<string, unknown>): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({});
  useEffect(() => {
    Promise.resolve()
      .then(() => findMock(path, mocks) as T)
      .then((data) => setState({ data }), (error: Error) => setState({ error }));
  }, [path, mocks]);
  return state;
}
