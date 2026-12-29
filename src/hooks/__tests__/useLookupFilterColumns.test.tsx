import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLookupFilterColumns } from '../useLookupFilterColumns';

const getFieldByIdService = vi.fn();
vi.mock('../../service/clientService', () => ({ getFieldByIdService: (...a: unknown[]) => getFieldByIdService(...a) }));

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};
const source = (uidt: string, meta?: unknown) => ({ data: { column: { id: 's', uidt, meta } } });
const lookup: Record<string, any> = { key: 'l', type: 'lookup', config: { lookup_column_id: 's' } };

describe('useLookupFilterColumns', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the columns as they are when nothing is a lookup', () => {
    const cols = [{ key: 'a', type: 'text' }];
    const { result } = renderHook(() => useLookupFilterColumns(cols), { wrapper });
    expect(result.current).toEqual(cols);
    expect(getFieldByIdService).not.toHaveBeenCalled();
  });

  it('handles missing columns', () => {
    const { result } = renderHook(() => useLookupFilterColumns(undefined as any), { wrapper });
    expect(result.current).toEqual([]);
  });

  it.each([
    ['Date', 'date', 'date'],
    ['Percent', 'percent', 'percent'],
    ['Time', 'time', 'time'],
    ['MultiSelect', 'multiSelect', 'multiSelect'],
    ['User', 'user', 'user'],
    ['CreatedBy', 'user', 'user'],
    ['JSON', 'text', 'json'],
  ])('types a lookup of %s as %s', async (uidt, expectedUidt, lookupType) => {
    getFieldByIdService.mockResolvedValue(source(uidt, JSON.stringify({ options: [{ title: 'x' }] })));
    const { result } = renderHook(() => useLookupFilterColumns([lookup]), { wrapper });
    await waitFor(() => expect(result.current[0].uidt).toBe(expectedUidt));
    expect(result.current[0].lookupType).toBe(lookupType);
  });

  it('keeps the options of the shown field', async () => {
    getFieldByIdService.mockResolvedValue(source('MultiSelect', JSON.stringify({ options: [{ title: 'x' }] })));
    const { result } = renderHook(() => useLookupFilterColumns([lookup]), { wrapper });
    await waitFor(() => expect(result.current[0].lookupType).toBe('multiSelect'));
    expect(result.current[0].options).toEqual([{ title: 'x' }]);
  });

  it.each([
    ['Attachment', 'attachment'],
    ['DateTime', 'datetime'],
  ])('types a lookup of %s as %s only, so the view filter hides it', async (uidt, expectedUidt) => {
    getFieldByIdService.mockResolvedValue(source(uidt));
    const { result } = renderHook(() => useLookupFilterColumns([lookup]), { wrapper });
    await waitFor(() => expect(result.current[0].uidt).toBe(expectedUidt));
    expect(result.current[0].lookupType).toBeUndefined();
  });

  it('leaves other source types, and settings kept as JSON text, alone', async () => {
    getFieldByIdService.mockResolvedValue(source('SingleLineText'));
    const col = { key: 'l', uidt: 'lookup', meta: JSON.stringify({ lookup_column_id: 's' }) };
    const { result } = renderHook(() => useLookupFilterColumns([col]), { wrapper });
    await waitFor(() => expect(getFieldByIdService).toHaveBeenCalledWith('s'));
    expect(result.current[0]).toEqual(col);
  });

  it('ignores lookups with broken settings', () => {
    const cols = [{ key: 'a', type: 'lookup', meta: 'nope' }, { key: 'b', type: 'lookup', meta: '5' }, { key: 'c', type: 'lookup' }];
    const { result } = renderHook(() => useLookupFilterColumns(cols), { wrapper });
    expect(result.current).toEqual(cols);
  });
});
