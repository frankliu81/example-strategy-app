import type { ManifestEntry } from '@app/module-sdk';

/**
 * Drops modules a deployment hides by config (app shell AC 19, NAV-1), e.g.
 * `NAV_HIDDEN_MODULES=sector`. Comma-separated ids, case and spaces ignored; unset shows all.
 */
export function visibleModules(modules: ManifestEntry[], hiddenSetting?: string): ManifestEntry[] {
  const hidden = new Set(
    (hiddenSetting ?? '').split(',').map((id) => id.trim().toLowerCase()).filter(Boolean),
  );
  return modules.filter((m) => !hidden.has(m.id.toLowerCase()));
}
