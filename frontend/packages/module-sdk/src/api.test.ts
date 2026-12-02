import type { GetResponse } from '@app/api-client';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { findMock, useDraftApi } from './api';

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
