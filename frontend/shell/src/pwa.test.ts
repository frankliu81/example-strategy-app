import { describe, expect, it } from 'vitest';
import { buildManifest } from '../pwa';

describe('home-screen manifest (AC 25)', () => {
  it('names the app from APP_ID and opens full screen with the logo icons', () => {
    const m = buildManifest('my-app');
    expect(m.name).toBe('my-app');
    expect(m.display).toBe('standalone');
    expect(m.icons.map((i) => i.sizes)).toEqual(['192x192', '512x512']);
  });
});
