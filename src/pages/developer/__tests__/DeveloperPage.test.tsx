import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import DeveloperPage from '../DeveloperPage';
import { DEVELOPER_ROUTE, useDeveloperPopup } from '../../../hooks/useDeveloperPopup';
import { useNavigationStore } from '../../../stores/navigationStore';
import { useWorkspaceAccess } from '../../../hooks/useWorkspaceAccess';

vi.mock('../../../service/clientService', () => ({ updateClientWorkspaceAndBase: vi.fn() }));
vi.mock('../../../hooks/useApi', () => ({ useWorkspaces: () => ({ isLoading: false }) }));
vi.mock('../../../hooks/useWorkspaceAccess', () => ({ useWorkspaceAccess: vi.fn() }));
vi.mock('../../../hooks/useDeveloper', () => ({
  useAppAuthStatus: () => ({
    data: { state: 'on', base_title: 'Sales', workspace_title: 'Acme', api: { enabled: true } },
    error: null,
    isLoading: false,
  }),
}));
vi.mock('../../../service/developerService', () => ({ DeveloperApiError: class extends Error {} }));
vi.mock('../screens/OverviewScreen', () => ({ default: () => <div>overview screen</div> }));
vi.mock('../screens/KeysScreen', () => ({ default: () => <div role="dialog">keys dialog</div> }));
vi.mock('../screens/LoginSettingsScreen', () => ({ default: () => <input aria-label="field" /> }));
vi.mock('../screens/RulesScreen', () => ({ default: () => null }));
vi.mock('../screens/UsersScreen', () => ({ default: () => null }));
vi.mock('../screens/TestAsUserScreen', () => ({ default: () => null }));
vi.mock('../screens/LogsScreen', () => ({ default: () => null }));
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
    fireEvent.click(screen.getByRole('button', { name: 'Login settings' }));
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

  it('closes on Escape, but not while an inner dialog is open or a field has the focus', () => {
    renderAt(`${DEV}/keys`);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(popup()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Login settings' }));
    fireEvent.keyDown(screen.getByLabelText('field'), { key: 'Escape' });
    expect(popup()).toBeInTheDocument();

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(popup()).not.toBeInTheDocument();
  });

  it('tells people who are not owners, with a way to close', () => {
    vi.mocked(useWorkspaceAccess).mockReturnValue({ isAdmin: false } as ReturnType<typeof useWorkspaceAccess>);
    renderAt(DEV);
    expect(screen.getByText('Only owners and co-owners')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[1]);
    expect(popup()).not.toBeInTheDocument();
  });
});
