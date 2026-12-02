// Types generated from the backend's OpenAPI spec (app shell AC 10). Regenerate with
// `make api-client` after changing an endpoint or Pydantic model; CI fails if this is stale.
import type { components, paths } from './schema';

export type { components, paths };
export type Schemas = components['schemas'];

/** API paths that answer GET. */
export type GetPath = {
  [P in keyof paths]: paths[P] extends { get: object } ? P : never;
}[keyof paths];

/** JSON body of a successful GET on `P`. */
export type GetResponse<P extends GetPath> = paths[P] extends {
  get: { responses: { 200: { content: { 'application/json': infer T } } } };
}
  ? T
  : never;
