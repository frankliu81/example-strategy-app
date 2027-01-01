import type { ComponentType } from 'react';

export { useApi, useDraftApi, isMockMode, findMock, setAccessTokenGetter, peekApi, forgetApi } from './api';
export type { GetPath, GetResponse, Schemas } from '@app/api-client';

/** What a UI module exposes as `./module` (its federation entry). See docs/modules/app-shell/plan.md. */
export interface ModuleDefinition {
  id: string;
  title: string;
  /** Rendered under `/<id>/*`; may use react-router `<Routes>` for its own sub-pages. */
  App: ComponentType;
  requiresAuth: boolean;
}

/** One entry of shell/public/modules.manifest.json. No `url` = listed but not built yet. */
export interface ManifestEntry {
  id: string;
  title: string;
  order: number;
  requiresAuth: boolean;
  url?: string;
}

