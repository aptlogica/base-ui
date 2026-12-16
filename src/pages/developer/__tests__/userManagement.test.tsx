import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import KeysScreen from '../screens/KeysScreen';
import OverviewScreen from '../screens/OverviewScreen';
import type { AppAuthStatus } from '../../../types/developer';

const { createKey, updateSettings, getApi } = vi.hoisted(() => ({ createKey: vi.fn(), updateSettings: vi.fn(), getApi: vi.fn() }));

vi.mock('../../../service/clientService', () => ({
  getApiOrigin: () => 'http://api.test',
  getBaseApiService: getApi,
  enableBaseApiService: vi.fn(),
  updateBaseApiSettingsService: updateSettings,
}));
vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }) }));
vi.mock('../../../hooks/useDeveloper', () => {
  const idle = () => ({ mutate: vi.fn(), isPending: false, error: null });
  return {
    developerKeys: { appAuth: (id: string) => ['appAuth', id] },
    useEnableAppAuth: idle,
    useDisableAppAuth: idle,
    useSyncAppAuth: idle,
    useApiKeys: () => ({ data: [], isLoading: false, error: null, refetch: vi.fn() }),
    useRevokeApiKey: idle,
    useCreateApiKey: () => ({ mutate: createKey, isPending: false }),
  };
});

const status = {
  state: 'on', configured: true, base_title: 'Sales', workspace_title: 'Acme', api: { enabled: true, base_path: '/api/v1/bs_1' },
  app_login: { status: 'on', other_bases_on: 0 }, grants: { state: 'in_step', tables: 0 }, checklist: [], warnings: [],
} as unknown as AppAuthStatus;

const show = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );

const api = (settings: object) => ({ data: { base_id: 'b1', enabled: true, base_path: '/api/v1/bs_1', settings } });

describe('User management API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateSettings.mockResolvedValue(api({ base_management: { enabled: false }, user_management: { enabled: true } }));
  });

  it('warns about the other bases before it is turned on', async () => {
    getApi.mockResolvedValue(api({ base_management: { enabled: false }, user_management: { enabled: false } }));
    show(<OverviewScreen baseId="b1" status={status} />);

    fireEvent.click(await screen.findByRole('switch', { name: 'User management API' }));
    expect(screen.getByText(/blocks them on every base of the workspace/)).toBeInTheDocument();
    expect(updateSettings).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(updateSettings).toHaveBeenCalledWith('b1', { user_management: { enabled: true } }));
    expect(await screen.findByText(/works on every base of Acme/)).toBeInTheDocument();
  });

  it('also asks before Base management is turned on, but not to turn it off', async () => {
    getApi.mockResolvedValue(api({ base_management: { enabled: false } }));
    updateSettings.mockImplementation((_id: string, sent: object) => Promise.resolve(api(sent)));
    show(<OverviewScreen baseId="b1" status={status} />);
    const toggle = await screen.findByRole('switch', { name: 'Base management API' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);
    expect(screen.getByText(/Deleting a table or column also deletes its data/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(updateSettings).not.toHaveBeenCalled();

    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(toggle).toBeChecked());
    expect(updateSettings).toHaveBeenLastCalledWith('b1', { base_management: { enabled: true } });

    await waitFor(() => expect(toggle).toBeEnabled());
    fireEvent.click(toggle);
    await waitFor(() => expect(updateSettings).toHaveBeenLastCalledWith('b1', { base_management: { enabled: false } }));
  });

  it('is not shown for a server without the feature', async () => {
    getApi.mockResolvedValue(api({ base_management: { enabled: true } }));
    show(<OverviewScreen baseId="b1" status={status} />);
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Base management API' })).toBeChecked());
    expect(screen.queryByRole('switch', { name: 'User management API' })).not.toBeInTheDocument();
  });

  it('is a permission of secret keys only', () => {
    show(<KeysScreen baseId="b1" status={status} />);
    fireEvent.click(screen.getByRole('button', { name: 'New key' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Server' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Can manage app users/ }));
    expect(screen.getByRole('note')).toHaveTextContent('every base of the workspace');
    fireEvent.click(screen.getByRole('button', { name: 'Create key' }));
    expect(createKey.mock.calls[0][0]).toMatchObject({ kind: 'secret', users_manage: true, schema_write: false });

    fireEvent.click(screen.getByRole('radio', { name: /Public key/ }));
    expect(screen.queryByRole('checkbox', { name: /Can manage app users/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create key' }));
    expect(createKey.mock.calls[1][0]).toMatchObject({ kind: 'public', users_manage: false });
  });
});
