import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AppAuthStatus, WorkspaceAppAuth } from '../../../types/developer';
import WorkspaceOverviewScreen from '../screens/WorkspaceOverviewScreen';
import OverviewScreen from '../screens/OverviewScreen';

// App login is turned on in the workspace's Developer first (its realm, no apps); each base then turns its
// API on, which adds the base's app.

const m = vi.hoisted(() => ({ switchWs: vi.fn(), enable: vi.fn() }));

vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }) }));
vi.mock('../../../service/clientService', () => ({ getApiOrigin: () => 'https://api.example.com' }));
vi.mock('../../../components/platform/useBaseApi', () => {
  const idle = { mutate: vi.fn(), isPending: false };
  return { useBaseApi: () => ({ data: undefined }), useDocsUrls: (_: unknown, base: string) => ({ isPrivate: false, ready: true, urls: { swagger: `${base}/docs`, redoc: `${base}/redoc`, spec: '', postman: '' } }), useEnableBaseApi: () => idle, useUpdateBaseApiSettings: () => idle };
});
vi.mock('../../../hooks/useDeveloper', () => {
  const idle = { mutate: vi.fn(), isPending: false };
  return {
    developerKeys: { appAuth: (id: string) => ['developer', 'app-auth', id] },
    useSwitchWorkspaceAppAuth: () => ({ mutate: m.switchWs, isPending: false }),
    useWorkspaceRoles: () => ({ data: undefined }),
    useWorkspaceLoginSettings: () => ({ data: undefined }),
    useWorkspaceRoleMutations: () => ({ sync: idle }),
    useEnableAppAuth: () => ({ mutate: m.enable, isPending: false, error: null }),
    useDisableAppAuth: () => idle,
    useSyncAppAuth: () => idle,
  };
});

const wsStatus = (state: string, apiOn = false): WorkspaceAppAuth => ({
  workspace_id: 'w1',
  workspace_title: 'City Clinic',
  configured: true,
  state,
  realm_id: state === 'on' ? 'ws_abcdefghij' : undefined,
  bases: [{ base_id: 'b1', title: 'Patients', api_on: apiOn, app_login: apiOn ? 'on' : 'off' }],
});

const baseStatus = (workspaceLogin: string, baseState = 'off', apiOn = false) =>
  ({
    base_id: 'b1',
    base_title: 'Patients',
    workspace_id: 'w1',
    workspace_title: 'City Clinic',
    state: baseState,
    configured: true,
    api: { base_id: 'b1', enabled: apiOn, public_id: apiOn ? 'bs_0123456789' : '' },
    app_login: { status: workspaceLogin, other_bases_on: 0 },
    grants: { state: 'in_step', tables: 1, synced: 1, pending_tables: [] },
    checklist: [],
    warnings: [],
  }) as unknown as AppAuthStatus;

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;

const renderIt = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/start']}>
        <Routes>
          <Route path="/start" element={ui} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => vi.clearAllMocks());

describe('Workspace app login switch', () => {
  it('turns app login on for the workspace', () => {
    renderIt(<WorkspaceOverviewScreen workspaceId="w1" status={wsStatus('off')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Turn on app login' }));
    expect(m.switchWs).toHaveBeenCalledWith(true, expect.anything());
  });

  it('asks before turning it off', () => {
    renderIt(<WorkspaceOverviewScreen workspaceId="w1" status={wsStatus('on', true)} />);
    expect(screen.getByText('ws_abcdefghij')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(m.switchWs).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off app login' }));
    expect(m.switchWs).toHaveBeenCalledWith(false, expect.anything());
  });

  it('says bases with their API on refuse requests while it is off', () => {
    renderIt(<WorkspaceOverviewScreen workspaceId="w1" status={wsStatus('off', true)} />);
    expect(screen.getByText(/1 base has its API on, but it refuse/)).toBeInTheDocument();
  });

  it('offers to try again after a failure', () => {
    renderIt(<WorkspaceOverviewScreen workspaceId="w1" status={{ ...wsStatus('failed'), last_error: 'Login service unreachable' }} />);
    expect(screen.getByText(/Login service unreachable/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(m.switchWs).toHaveBeenCalledWith(true, expect.anything());
  });
});

describe('A base while the workspace is off', () => {
  it('can’t turn its API on, and links to the workspace', () => {
    renderIt(<OverviewScreen baseId="b1" status={baseStatus('off')} />);
    expect(screen.getByRole('button', { name: 'Turn on API' })).toBeDisabled();
    const note = screen.getByText(/Turn on app login for City Clinic first/).closest('[role="note"]') as HTMLElement;
    fireEvent.click(within(note).getByRole('button', { name: 'Open workspace' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/workspace/w1/developer');
  });

  it('turns its API on once the workspace is on', () => {
    renderIt(<OverviewScreen baseId="b1" status={baseStatus('on')} />);
    expect(screen.queryByText(/first, in the workspace’s Developer/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn on API' }));
    expect(m.enable).toHaveBeenCalled();
  });
});
