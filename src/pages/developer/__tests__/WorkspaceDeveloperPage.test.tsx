import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import WorkspaceDeveloperPage from '../WorkspaceDeveloperPage';
import { useWorkspaceAccess } from '../../../hooks/useWorkspaceAccess';
import { useNavigationStore } from '../../../stores/navigationStore';

let state = 'on';

vi.mock('../../../service/clientService', () => ({ updateClientWorkspaceAndBase: vi.fn() }));
vi.mock('../../../hooks/useApi', () => ({ useWorkspaces: () => ({ isLoading: false }) }));
vi.mock('../../../hooks/useWorkspaceAccess', () => ({ useWorkspaceAccess: vi.fn() }));
vi.mock('../../../service/developerService', () => ({ DeveloperApiError: class extends Error {} }));
vi.mock('../../../hooks/useDeveloper', () => ({
  useWorkspaceAppAuth: (id?: string) => ({
    data: id
      ? {
          workspace_id: 'w1',
          workspace_title: 'City Clinic',
          configured: true,
          state,
          bases: [
            { base_id: 'b1', title: 'Patients', api_on: true, app_login: 'on' },
            { base_id: 'b3', title: 'Pharmacy', api_on: false, app_login: 'off' },
          ],
        }
      : undefined,
    error: null,
    isLoading: false,
  }),
}));
vi.mock('../DeveloperPage', () => ({
  NoAccess: () => <div>no access</div>,
  StatusPill: ({ label }: { label: string }) => <span>{label}</span>,
}));
vi.mock('../screens/WorkspaceOverviewScreen', () => ({ default: () => <div>workspace overview</div> }));
vi.mock('../screens/WorkspaceRolesScreen', () => ({ default: () => <div>workspace roles</div> }));
vi.mock('../screens/LoginSettingsScreen', () => ({ default: ({ baseId }: { baseId: string }) => <div>login settings of [{baseId}]</div> }));
vi.mock('../screens/UsersScreen', () => ({ default: () => <div>workspace users</div> }));
vi.mock('../screens/TestAsUserScreen', () => ({ default: () => null }));
vi.mock('../screens/UserGuide', () => ({ default: () => null }));
vi.mock('../screens/BaseScoped', () => ({ BaseScoped: () => null }));

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/workspace/:workspaceId/developer/:screen?" element={<WorkspaceDeveloperPage onClose={vi.fn()} />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Workspace Developer', () => {
  beforeEach(() => {
    state = 'on';
    vi.mocked(useWorkspaceAccess).mockReturnValue({ isAdmin: true } as ReturnType<typeof useWorkspaceAccess>);
    useNavigationStore.setState({ selectedWorkspaceId: 'w0', selectedBaseId: 'b9' });
  });

  it('shows the workspace, its app login and the menu of the mockup', () => {
    renderAt('/workspace/w1/developer');
    expect(screen.getByRole('heading', { name: 'Developer · City Clinic workspace' })).toBeInTheDocument();
    expect(screen.getByText('App login on')).toBeInTheDocument();
    expect(screen.getByText('Workspace level')).toBeInTheDocument();
    for (const name of ['Overview', 'Documentation', 'Login settings', 'Roles & rules', 'App users', 'Test as user', 'Patients', 'Pharmacy'])
      expect(screen.getByRole('button', { name: new RegExp(name) })).toBeInTheDocument();
    expect(screen.getByText('workspace overview')).toBeInTheDocument();
    expect(useNavigationStore.getState().selectedWorkspaceId).toBe('w1');
  });

  it('opens a screen of the workspace from the menu', () => {
    renderAt('/workspace/w1/developer/login');
    expect(screen.getByText('login settings of []')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /App users/ }));
    expect(screen.getByText('workspace users')).toBeInTheDocument();
  });

  it('opens a base’s Developer from the list of bases', () => {
    renderAt('/workspace/w1/developer');
    fireEvent.click(screen.getByRole('button', { name: /Patients/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/workspace/w1/base/b1/developer');
  });

  it('locks Users & access until a base turns app login on', () => {
    state = 'off';
    renderAt('/workspace/w1/developer/users');
    expect(screen.getByText('workspace overview')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /App users/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Documentation/ })).toBeEnabled();
  });
});
