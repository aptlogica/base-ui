import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import DeveloperPage from '../DeveloperPage';
import { DEVELOPER_ROUTE, WORKSPACE_DEVELOPER_ROUTE, useDeveloperPopup } from '../../../hooks/useDeveloperPopup';
import { useNavigationStore } from '../../../stores/navigationStore';
import { useWorkspaceAccess } from '../../../hooks/useWorkspaceAccess';

vi.mock('../../../service/clientService', () => ({ updateClientWorkspaceAndBase: vi.fn(), getApiOrigin: () => 'https://api.example.com' }));
vi.mock('../../../hooks/useApi', () => ({ useWorkspaces: () => ({ isLoading: false }) }));
vi.mock('../../../hooks/useWorkspaceAccess', () => ({ useWorkspaceAccess: vi.fn() }));
const { appAuthStatus, baseApi, workspace } = vi.hoisted(() => ({
  workspace: { on: true, isLoading: false },
  appAuthStatus: vi.fn(),
  baseApi: { enabled: true },
}));
vi.mock('../../../hooks/useDeveloper', () => ({
  useWorkspaceDeveloperOn: () => workspace,
  useAppAuthStatus: (baseId?: string) => {
    appAuthStatus(baseId);
    return {
      data: baseId && { state: 'on', base_title: 'Sales', workspace_title: 'Acme', api: { enabled: true } },
      error: null,
      isLoading: false,
    };
  },
}));
vi.mock('../../../components/platform/useBaseApi', () => ({
  useBaseApi: (baseId?: string) => ({
    data: baseId && { base_id: baseId, enabled: baseApi.enabled, base_path: '/api/v1/bs_1' },
    error: null,
    isLoading: false,
  }),
}));
vi.mock('../../../service/developerService', () => ({ DeveloperApiError: class extends Error {} }));
vi.mock('../screens/OverviewScreen', () => ({ default: () => <div>overview screen</div> }));
vi.mock('../screens/KeysScreen', () => ({ default: () => <div role="dialog">keys dialog</div> }));
vi.mock('../screens/LogsScreen', () => ({ default: ({ viewOnly }: { viewOnly?: boolean }) => <input aria-label={viewOnly ? 'view-only field' : 'field'} /> }));
vi.mock('../screens/StorageScreen', () => ({ default: () => null }));
vi.mock('../screens/DocumentationScreen', () => ({ default: () => null }));
vi.mock('../../../components/platform/docs/ApiDocsView', () => ({ default: () => null }));
vi.mock('../../../components/platform/DeveloperLogs', () => ({ default: () => null }));

const DEV = '/workspace/w1/base/b1/developer';
const VIEW = '/workspace/w1/base/b2/table/t1/v1';

const Behind = () => {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(DEV)}>
      behind {pathname}
      {search}
    </button>
  );
};

const WorkspaceAt = () => {
  const { pathname, search } = useLocation();
  return (
    <div>
      workspace developer {pathname}
      {search}
    </div>
  );
};

const App = () => {
  const { isOpen, pageBehind, close } = useDeveloperPopup();
  return (
    <>
      <Routes location={pageBehind}>
        <Route path="*" element={<Behind />} />
      </Routes>
      {isOpen && (
        <Routes>
          <Route path={DEVELOPER_ROUTE} element={<DeveloperPage onClose={close} />} />
          <Route path={WORKSPACE_DEVELOPER_ROUTE} element={<WorkspaceAt />} />
        </Routes>
      )}
    </>
  );
};

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
const popup = () => screen.queryByRole('dialog', { name: 'Developer' });

describe('Developer popup', () => {
  beforeEach(() => {
    vi.mocked(useWorkspaceAccess).mockReturnValue({ isAdmin: true } as ReturnType<typeof useWorkspaceAccess>);
    useNavigationStore.setState({ selectedWorkspaceId: 'w1', selectedBaseId: 'b2' });
  });

  it('opens over the current page, without breadcrumb or back buttons, and closes back to it', () => {
    renderAt(`${VIEW}?q=1`);
    fireEvent.click(screen.getByText(`behind ${VIEW}?q=1`));

    expect(popup()).toBeInTheDocument();
    expect(screen.getByText('Sales')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /back/i })).not.toBeInTheDocument();
    expect(screen.getByText(`behind ${VIEW}?q=1`)).toBeInTheDocument();

    // Still the same page behind after changing screens
    fireEvent.click(screen.getByRole('button', { name: 'Logs & usage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(popup()).not.toBeInTheDocument();
    expect(screen.getByText(`behind ${VIEW}?q=1`)).toBeInTheDocument();
  });

  it('shows the workspace home page behind on a direct link', () => {
    renderAt(DEV);
    expect(popup()).toBeInTheDocument();
    expect(screen.getByText('behind /workspace/w1')).toBeInTheDocument();
  });

  it('keeps its base selected while open and gives the page its own back on close', () => {
    renderAt(VIEW);
    fireEvent.click(screen.getByText(`behind ${VIEW}`));
    expect(useNavigationStore.getState().selectedBaseId).toBe('b1');

    act(() => useNavigationStore.setState({ selectedBaseId: null }));
    expect(useNavigationStore.getState().selectedBaseId).toBe('b1');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(useNavigationStore.getState().selectedBaseId).toBeNull();
  });

  it('asks to turn on the workspace first, and leads owners there', () => {
    workspace.on = false;
    try {
      renderAt(`${DEV}/keys`);
      expect(screen.getByText('Turn on app login first')).toBeInTheDocument();
      expect(screen.queryByText('keys dialog')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Open workspace Developer' }));
      expect(screen.getByText('workspace developer /workspace/w1/developer')).toBeInTheDocument();
    } finally {
      workspace.on = true;
    }
  });

  it('tells maintainers whom to ask while the workspace is off', () => {
    vi.mocked(useWorkspaceAccess).mockReturnValue({ isAdmin: false, isFullAccess: true } as ReturnType<typeof useWorkspaceAccess>);
    workspace.on = false;
    try {
      renderAt(DEV);
      expect(screen.getByText(/Ask an owner or co-owner/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Open workspace Developer' })).not.toBeInTheDocument();
    } finally {
      workspace.on = true;
    }
  });

  it('closes on Escape, but not while an inner dialog is open or a field has the focus', () => {
    renderAt(`${DEV}/keys`);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(popup()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Logs & usage' }));
    fireEvent.keyDown(screen.getByLabelText('field'), { key: 'Escape' });
    expect(popup()).toBeInTheDocument();

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(popup()).not.toBeInTheDocument();
  });

  it('has no Users & access: those screens are the workspace’s, and old links open them there', () => {
    renderAt(DEV);
    expect(screen.queryByText('Users & access')).not.toBeInTheDocument();
    for (const name of ['Login settings', 'Roles & rules', 'App users', 'Test as user']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it.each([
    ['login', '/workspace/w1/developer/login'],
    ['users', '/workspace/w1/developer/users'],
    ['test', '/workspace/w1/developer/test?base=b1'],
    ['rules?tab=folder', '/workspace/w1/developer/rules?tab=rules&base=b1&kind=folder'],
  ])('sends the base’s old %s screen to the workspace', (from, to) => {
    renderAt(`${DEV}/${from}`);
    expect(screen.getByText(`workspace developer ${to}`)).toBeInTheDocument();
  });

  describe('for a workspace maintainer', () => {
    beforeEach(() => {
      appAuthStatus.mockClear();
      baseApi.enabled = true;
      vi.mocked(useWorkspaceAccess).mockReturnValue({ isAdmin: false, isFullAccess: true } as ReturnType<typeof useWorkspaceAccess>);
    });

    it('shows the API status and the logs only, without asking for the owners’ status', () => {
      renderAt(DEV);
      expect(screen.getByRole('heading', { name: 'API status' })).toBeInTheDocument();
      expect(screen.getByText('https://api.example.com/api/v1/bs_1')).toBeInTheDocument();
      expect(screen.getByText('View only')).toBeInTheDocument();
      for (const name of ['API keys', 'Documentation', 'API reference', 'Storage API', 'Workspace settings']) {
        expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
      }
      fireEvent.click(screen.getByRole('button', { name: 'Logs & usage' }));
      expect(screen.getByLabelText('view-only field')).toBeInTheDocument();
      expect(appAuthStatus.mock.calls.every(([id]) => id === undefined)).toBe(true);
    });

    it.each(['keys', 'storage'])('shows the API status for a link to %s', (to) => {
      renderAt(`${DEV}/${to}`);
      expect(screen.getByRole('heading', { name: 'API status' })).toBeInTheDocument();
      expect(screen.queryByText('keys dialog')).not.toBeInTheDocument();
    });

    it('locks the logs while the API is off', () => {
      baseApi.enabled = false;
      renderAt(`${DEV}/logs`);
      expect(screen.getByRole('heading', { name: 'API status' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Logs & usage' })).toBeDisabled();
    });
  });

  it('tells people who are not owners, with a way to close', () => {
    vi.mocked(useWorkspaceAccess).mockReturnValue({ isAdmin: false } as ReturnType<typeof useWorkspaceAccess>);
    renderAt(DEV);
    expect(screen.getByText('You don’t have access to Developer')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));
    expect(popup()).not.toBeInTheDocument();
  });
});
