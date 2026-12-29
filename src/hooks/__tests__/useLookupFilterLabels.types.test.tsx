import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLookupFilterLabels } from '../useLookupFilterLabels';

const getFieldByIdService = vi.fn();
vi.mock('../../service/clientService', () => ({ getFieldByIdService: (...a: unknown[]) => getFieldByIdService(...a) }));
let tenantUsers: unknown;
vi.mock('../useApi', () => ({ useGetTenantUsers: () => ({ data: tenantUsers }) }));

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};
const col = { key: 'l', id: 'l', type: 'lookup', config: { lookup_column_id: 's' } };
const load = async (uidt: string, meta: unknown = {}) => {
  getFieldByIdService.mockResolvedValue({ data: { column: { id: 's', uidt, meta } } });
  const { result } = renderHook(() => useLookupFilterLabels([col], [{ column: 'l' }]), { wrapper });
  await waitFor(() => expect(result.current.l).toBeTypeOf('function'));
  return result.current.l;
};

describe('useLookupFilterLabels by the shown type', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantUsers = undefined;
  });

  it('formats dates as the lookup cell does', async () => {
    const fn = await load('Date');
    const out = fn(['2024-05-10']);
    expect(out).toHaveLength(1);
    expect(out[0]).toBeTypeOf('string');
  });

  it('formats percents and keeps non-numbers', async () => {
    const fn = await load('Percent');
    expect(fn([12, 'abc'])).toEqual(['12%', 'abc']);
  });

  it('shows users by name, falling back through their details and to the id', async () => {
    tenantUsers = [
      { id: 'u1', display_name: 'Ann' },
      { id: 'u2', first_name: 'Bob', last_name: 'Lee' },
      { id: 'u3', email: 'c@x.io' },
      { id: 'u4' },
      { display_name: 'no id' },
    ];
    const fn = await load('User');
    expect(fn(['u1, u2', 'u3', 'u4', 'zzz'])).toEqual(['Ann', 'Bob Lee', 'c@x.io', 'u4', 'zzz']);
  });

  it('shows ids when the users are not loaded', async () => {
    tenantUsers = 'nope';
    const fn = await load('CreatedBy');
    expect(fn(['u1'])).toEqual(['u1']);
  });
});
