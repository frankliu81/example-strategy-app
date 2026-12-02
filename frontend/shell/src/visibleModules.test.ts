import type { ManifestEntry } from '@app/module-sdk';
import { describe, expect, it } from 'vitest';
import { visibleModules } from './visibleModules';

const modules = ['macro', 'stock', 'sector'].map(
  (id, i): ManifestEntry => ({ id, title: id, order: i, requiresAuth: false }),
);
const ids = (list: ManifestEntry[]) => list.map((m) => m.id);

describe('visibleModules (AC 19)', () => {
  it('shows every module when nothing is hidden', () => {
    expect(ids(visibleModules(modules))).toEqual(['macro', 'stock', 'sector']);
    expect(ids(visibleModules(modules, ''))).toEqual(['macro', 'stock', 'sector']);
  });

  it('hides the listed modules, ignoring case and spaces', () => {
    expect(ids(visibleModules(modules, 'sector'))).toEqual(['macro', 'stock']);
    expect(ids(visibleModules(modules, ' Sector , STOCK '))).toEqual(['macro']);
  });

  it('ignores unknown ids', () => {
    expect(ids(visibleModules(modules, 'nope'))).toEqual(['macro', 'stock', 'sector']);
  });
});
