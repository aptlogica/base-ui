import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useDuplicateRow } from '../useApi';

vi.mock('@tanstack/react-query', () => ({ useQuery: vi.fn(), useMutation: vi.fn(), useQueryClient: vi.fn() }));
vi.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: '/' }) }));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

const invalidateQueries = vi.fn();

const duplicated = (linkedTableIds?: string[]) => {
  renderHook(() => useDuplicateRow(linkedTableIds));
  const options = vi.mocked(useMutation).mock.calls.at(-1)?.[0] as any;
  options.onSuccess(undefined, { model_id: 't1', row_id: 1 });
};

describe('useDuplicateRow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useQueryClient).mockReturnValue({ invalidateQueries } as any);
  });

  it('refreshes linked tables even when they are not open', () => {
    duplicated(['t2', 't1']);
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['tables', 't1'], refetchType: 'active' });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['tables', 't2'], refetchType: 'all' });
    expect(invalidateQueries).not.toHaveBeenCalledWith({ queryKey: ['tables', 't1'], refetchType: 'all' });
  });

  it('refreshes only the table itself without links', () => {
    duplicated();
    expect(invalidateQueries.mock.calls.every(([q]) => q.queryKey[1] === 't1')).toBe(true);
  });
});
