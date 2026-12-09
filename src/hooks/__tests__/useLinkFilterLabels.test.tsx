import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLinkFilterLabels } from '../useLinkFilterLabels';

const getTableByIdService = vi.fn();
vi.mock('../../service/clientService', () => ({ getTableByIdService: (...a: unknown[]) => getTableByIdService(...a) }));

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

const linkColumn = (extra: Record<string, unknown> = {}) => ({
  key: 'owner',
  id: 'col-owner',
  title: 'Owner',
  column_name: 'owner',
  type: 'links',
  config: { relation: { with: 'tbl-users' }, display_column_id: 'c-name' },
  ...extra,
});
const textColumn = { key: 'name', id: 'col-name', title: 'Name', type: 'text' };

const linkedTable = {
  data: {
    columns: [{ id: 'c-name', column_name: 'name', title: 'Name', uidt: 'text' }],
    records: [{ id: 1, name: 'Acme' }, { id: 2, name: 'Globex' }],
  },
};

describe('useLinkFilterLabels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getTableByIdService.mockResolvedValue(linkedTable);
  });

  it('reads nothing when no filter uses a link field', () => {
    const { result } = renderHook(() => useLinkFilterLabels([linkColumn(), textColumn], [{ column: 'name' }]), { wrapper });
    expect(result.current).toEqual({});
    expect(getTableByIdService).not.toHaveBeenCalled();
  });

  it('names the linked rows by the display column once the linked table has loaded', async () => {
    const { result } = renderHook(() => useLinkFilterLabels([linkColumn(), textColumn], [{ column: 'owner' }]), { wrapper });
    await waitFor(() => expect(result.current.owner([{ id: 1 }, { id: 2 }])).toEqual(['Acme', 'Globex']));
    expect(getTableByIdService).toHaveBeenCalledWith('tbl-users');
  });

  it('names a row by its key before the table has loaded, or when the row is not in it', async () => {
    const { result } = renderHook(() => useLinkFilterLabels([linkColumn()], [{ column: 'owner' }]), { wrapper });
    expect(result.current.owner([{ id: 7 }])).toEqual(['7']);
    await waitFor(() => expect(result.current.owner([{ id: 1 }])).toEqual(['Acme']));
    expect(result.current.owner([{ id: 99 }])).toEqual(['99']);
    expect(result.current.owner([])).toEqual([]);
  });

  it('finds the filtered column by id, title or column name, reads the meta as text, and skips a link without a table', async () => {
    const asText = linkColumn({ config: JSON.stringify({ relation: { with: 'tbl-users' }, display_column_id: 'c-name' }) });
    const { result } = renderHook(
      () =>
        useLinkFilterLabels(
          [asText, linkColumn({ key: 'x', id: 'x', title: 'X', column_name: 'x', config: '{not json' }), linkColumn({ key: 'y', id: 'y', title: 'Y', column_name: 'y', config: null })],
          [{ column: 'Owner' }, { column: 'x' }, { column: 'y' }],
        ),
      { wrapper },
    );
    await waitFor(() => expect(result.current.owner([{ id: 2 }])).toEqual(['Globex']));
    expect(result.current.x).toBeUndefined();
    expect(result.current.y).toBeUndefined();
  });

  it('names a composite key without a row by its parts', async () => {
    const { result } = renderHook(() => useLinkFilterLabels([linkColumn()], [{ column: 'owner' }]), { wrapper });
    expect(result.current.owner([{ a: 'x', b: 'y' }])).toEqual(['x / y']);
  });

  it('writes the parts of a key as text: numbers, booleans, empty parts, and a part that is an object as JSON', () => {
    const { result } = renderHook(() => useLinkFilterLabels([linkColumn()], [{ column: 'owner' }]), { wrapper });
    expect(result.current.owner([{ a: 1, b: true, c: null }])).toEqual(['1 / true / ']);
    expect(result.current.owner([{ a: { n: 1 }, b: [1, 2] }])).toEqual(['{"n":1} / [1,2]']);
    expect(result.current.owner([{ a: () => 1 }])).toEqual(['']);
  });

  it('copes with missing columns and filters', () => {
    const { result } = renderHook(() => useLinkFilterLabels(undefined as unknown as any[], undefined as unknown as any[]), { wrapper });
    expect(result.current).toEqual({});
  });
});
