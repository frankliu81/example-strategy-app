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

interface ApiState<T> {
  data?: T;
  error?: Error;
}

/**
 * GET a backend path, or read it from the module's mocks in mock mode. Typed from the
 * generated API client: the path must exist and the response type follows the backend.
 * Pass `import.meta.glob('../mocks/*.json', { eager: true, import: 'default' })` as `mocks`.
 */
export function useApi<P extends GetPath>(
  path: P,
  mocks: Record<string, unknown>,
): ApiState<GetResponse<P>> {
  type T = GetResponse<P>;
  const [state, setState] = useState<ApiState<T>>({});
  useEffect(() => {
    const load = isMockMode()
      ? Promise.resolve().then(() => findMock(path, mocks) as T)
      : fetch(path, { headers: authHeaders() }).then((r) => {
          if (!r.ok) throw new Error(`${r.status} ${r.statusText} from ${path}`);
          return r.json() as Promise<T>;
        });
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
