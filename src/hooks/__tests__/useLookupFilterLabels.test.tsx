import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLookupFilterLabels } from '../useLookupFilterLabels';

const getFieldByIdService = vi.fn();
vi.mock('../../service/clientService', () => ({ getFieldByIdService: (...a: unknown[]) => getFieldByIdService(...a) }));

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

const lookupColumn = { key: 'amt', id: 'col-amt', title: 'Amount', type: 'lookup', config: { lookup_column_id: 'src-1' } };
const textColumn = { key: 'name', id: 'col-name', title: 'Name', type: 'text' };

describe('useLookupFilterLabels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads nothing when no filter uses a lookup', () => {
    const { result } = renderHook(() => useLookupFilterLabels([lookupColumn, textColumn], [{ column: 'name' }]), { wrapper });
    expect(result.current).toEqual({});
    expect(getFieldByIdService).not.toHaveBeenCalled();
  });

  it('shows the numbers of a decimal source column with its precision', async () => {
    getFieldByIdService.mockResolvedValue({ data: { column: { id: 'src-1', uidt: 'Decimal', meta: JSON.stringify({ precision: '1.0' }) } } });
    const { result } = renderHook(() => useLookupFilterLabels([lookupColumn], [{ column: 'amt' }]), { wrapper });
    await waitFor(() => expect(result.current.amt).toBeTypeOf('function'));
    expect(result.current.amt([73.09, '5'])).toEqual(['73.1', '5.0']);
    expect(result.current.amt(null)).toEqual([]);
  });

  it('has no resolver for a source column that is not a decimal', async () => {
    getFieldByIdService.mockResolvedValue({ data: { column: { id: 'src-1', uidt: 'SingleLineText' } } });
    const { result } = renderHook(() => useLookupFilterLabels([lookupColumn], [{ column: 'amt' }]), { wrapper });
    await waitFor(() => expect(getFieldByIdService).toHaveBeenCalled());
    expect(result.current).toEqual({});
  });

  it('reads the settings of a lookup column kept as JSON text', async () => {
    getFieldByIdService.mockResolvedValue({ data: { column: { id: 'src-1', uidt: 'Decimal', meta: JSON.stringify({ precision: '1.0' }) } } });
    const column = { key: 'amt', id: 'col-amt', title: 'Amount', type: 'lookup', meta: JSON.stringify({ lookup_column_id: 'src-1' }) };
    const { result } = renderHook(() => useLookupFilterLabels([column], [{ column: 'amt' }]), { wrapper });
    await waitFor(() => expect(result.current.amt).toBeTypeOf('function'));
    expect(getFieldByIdService).toHaveBeenCalledWith('src-1');
  });

  it('skips a lookup whose settings are not JSON or name no source field', () => {
    const broken = { key: 'a', id: 'a', type: 'lookup', meta: 'not json' };
    const notObject = { key: 'b', id: 'b', type: 'lookup', meta: '5' };
    const none = { key: 'c', id: 'c', type: 'lookup' };
    const { result } = renderHook(
      () => useLookupFilterLabels([broken, notObject, none], [{ column: 'a' }, { column: 'b' }, { column: 'c' }]),
      { wrapper }
    );
    expect(result.current).toEqual({});
    expect(getFieldByIdService).not.toHaveBeenCalled();
  });

  it('finds the lookup a filter names by its id, title or column name, and uses the type from uidt', async () => {
    getFieldByIdService.mockResolvedValue({ data: { column: { id: 'src-1', type: 'currency', meta: { precision: 1 } } } });
    const byTitle = { key: 'k1', title: 'Total', uidt: 'lookup', config: { lookup_column_id: 'src-1' } };
    const byName = { column_name: 'k2', uidt: 'lookup', config: { lookup_column_id: 'src-1' } };
    const { result } = renderHook(
      () => useLookupFilterLabels([byTitle, byName], [{ column: 'Total' }, { column: 'k2' }]),
      { wrapper }
    );
    await waitFor(() => expect(result.current.k1).toBeTypeOf('function'));
    expect(result.current.k2).toBeTypeOf('function');
  });

  it('keeps text that is not a number as it is', async () => {
    getFieldByIdService.mockResolvedValue({ data: { column: { id: 'src-1', uidt: 'Decimal', meta: { precision: '1.0' } } } });
    const { result } = renderHook(() => useLookupFilterLabels([lookupColumn], [{ column: 'amt' }]), { wrapper });
    await waitFor(() => expect(result.current.amt).toBeTypeOf('function'));
    expect(result.current.amt(['n/a', ' '])).toEqual(['n/a', ' ']);
  });

  it('has no resolver while the source column has not loaded or could not be read', async () => {
    getFieldByIdService.mockRejectedValue(new Error('boom'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { result } = renderHook(() => useLookupFilterLabels([lookupColumn], [{ column: 'amt' }]), { wrapper });
    expect(result.current).toEqual({});
    await waitFor(() => expect(getFieldByIdService).toHaveBeenCalled());
    expect(result.current).toEqual({});
    spy.mockRestore();
  });
});
