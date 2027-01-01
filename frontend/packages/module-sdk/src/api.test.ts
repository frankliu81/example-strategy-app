import type { GetResponse } from '@app/api-client';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { findMock, forgetApi, peekApi, setAccessTokenGetter, useApi, useDraftApi } from './api';

describe('findMock', () => {
  const mocks = { '../mocks/summary.json': { module: 'macro' } };

  it('maps an API path to the mock file with the same last segment', () => {
    expect(findMock('/api/macro/summary', mocks)).toEqual({ module: 'macro' });
  });

  it('names the missing file', () => {
    expect(() => findMock('/api/macro/calendar', mocks)).toThrow('mocks/calendar.json');
  });
});

describe('generated API types (AC 10)', () => {
  it('types responses from the backend spec and rejects unknown paths', () => {
    expectTypeOf<GetResponse<'/api/macro/summary'>['headline']>().toEqualTypeOf<string>();
    expectTypeOf<GetResponse<'/api/me'>['user_id']>().toEqualTypeOf<string>();
    // @ts-expect-error unknown paths don't type-check
    expectTypeOf<GetResponse<'/api/nope'>>().toBeNever();
  });
});

describe('useDraftApi (mock-first)', () => {
  it('reads the mock for an endpoint the backend does not have yet', async () => {
    const mocks = { '../mocks/calendar.json': [{ date: '2026-12-09', event: 'FOMC' }] };
    const { result } = renderHook(() => useDraftApi<{ event: string }[]>('/api/macro/calendar', mocks));
    await waitFor(() => expect(result.current.data?.[0].event).toBe('FOMC'));
  });
});

describe('remembered answers (performance.md)', () => {
  const signIn = (sub: string) => setAccessTokenGetter(() => `x.${btoa(JSON.stringify({ sub }))}.y`);
  const mocks = {};
  const load = () => renderHook(() => useApi('/api/macro/summary', mocks, { keep: true }));
  afterEach(() => {
    forgetApi();
    setAccessTokenGetter(() => undefined);
    vi.unstubAllGlobals();
  });

  it('shows the last answer at once, to the same user only, until something is written', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ headline: 'mine' })))));
    signIn('me');
    await waitFor(() => expect(peekApi('/api/macro/summary')).toBeUndefined());
    const first = load();
    await waitFor(() => expect(first.result.current.data?.headline).toBe('mine'));
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    expect(load().result.current.data?.headline).toBe('mine');
    signIn('someone-else');
    expect(load().result.current.data).toBeUndefined();
    signIn('me');
    forgetApi();
    expect(load().result.current.data).toBeUndefined();
  });
});
