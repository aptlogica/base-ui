import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useWorkspaceDeveloperOn } from '../useDeveloper';
import { developerService } from '../../service/developerService';

vi.mock('../../service/developerService', () => ({ developerService: { getWorkspaceAppState: vi.fn() } }));
const read = vi.mocked(developerService.getWorkspaceAppState);

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const settled = async (enabled = true) => {
  const { result } = renderHook(() => useWorkspaceDeveloperOn('w1', enabled), { wrapper });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  return result.current.on;
};

describe('useWorkspaceDeveloperOn', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    [{ configured: true, state: 'on' }, true],
    [{ configured: true, state: 'off' }, false],
    [{ configured: true, state: 'failed' }, false],
    [{ configured: false, state: 'off' }, true],
  ])('for %o is %s', async (state, on) => {
    read.mockResolvedValue(state);
    expect(await settled()).toBe(on);
  });

  it('keeps Developer when the state cannot be read', async () => {
    read.mockRejectedValue(new Error('no answer'));
    expect(await settled()).toBe(true);
  });

  it('asks nothing for people who may not open Developer', async () => {
    expect(await settled(false)).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });
});
