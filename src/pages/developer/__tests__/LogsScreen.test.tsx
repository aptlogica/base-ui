import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import LogsScreen from '../screens/LogsScreen';

const { useAppRules, useBaseTables } = vi.hoisted(() => ({ useAppRules: vi.fn(), useBaseTables: vi.fn() }));
vi.mock('../../../hooks/useDeveloper', () => ({
  useAppRules,
  useApiLogs: () => ({ data: { pages: [{ entries: [] }] }, error: null, isLoading: false }),
  useApiUsage: () => ({ data: [], error: null, isLoading: false }),
}));
vi.mock('../../../hooks/useApi', () => ({ useBaseTables }));

describe('Logs & usage table filter', () => {
  beforeEach(() => {
    useAppRules.mockReset().mockImplementation((id: string) => ({ data: id ? { tables: [{ id: 't1', title: 'From rules' }] } : undefined }));
    useBaseTables.mockReset().mockImplementation((id: string) => ({ data: id ? { data: [{ id: 't1', title: 'From base' }] } : undefined }));
  });

  it('lists the tables of the access rules for owners', () => {
    render(<LogsScreen baseId="b1" basePath="/api/v1/bs_1" />);
    expect(screen.getByRole('option', { name: 'From rules' })).toBeInTheDocument();
    expect(useBaseTables).toHaveBeenCalledWith('');
  });

  it('lists the base’s tables for maintainers, without reading the owners’ access rules', () => {
    render(<LogsScreen baseId="b1" basePath="/api/v1/bs_1" viewOnly />);
    expect(screen.getByRole('option', { name: 'From base' })).toBeInTheDocument();
    expect(useAppRules).toHaveBeenCalledWith('');
  });
});
