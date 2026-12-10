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
});
