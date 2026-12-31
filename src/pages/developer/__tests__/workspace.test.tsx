import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { AppUserBaseSummary, AppUserDetail, WorkspaceAppAuth, WorkspaceLoginSettings, WorkspaceRoles } from '../../../types/developer';
import UsersScreen from '../screens/UsersScreen';
import LoginSettingsScreen from '../screens/LoginSettingsScreen';
import WorkspaceRolesScreen from '../screens/WorkspaceRolesScreen';

const m = vi.hoisted(() => ({
  setRoles: vi.fn(),
  setApps: vi.fn(),
  create: vi.fn(),
  saveWs: vi.fn(),
  createRole: vi.fn(),
  sync: vi.fn(),
  removeRole: vi.fn(),
}));

let user: AppUserDetail;
let ws: WorkspaceLoginSettings;
let roles: WorkspaceRoles;
let summary: AppUserBaseSummary[];

const wsStatus: WorkspaceAppAuth = {
  workspace_id: 'w1',
  workspace_title: 'City Clinic',
  configured: true,
  state: 'on',
  bases: [
    { base_id: 'b1', title: 'Patients', api_on: true, app_login: 'on' },
    { base_id: 'b2', title: 'Billing', api_on: true, app_login: 'on' },
    { base_id: 'b3', title: 'Pharmacy', api_on: false, app_login: 'off' },
  ],
};

vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }) }));
vi.mock('../screens/RulesScreen', () => ({ default: ({ baseId }: { baseId: string }) => <div>rules of {baseId}</div> }));
vi.mock('../../../hooks/useDeveloper', () => {
  const idle = { mutate: vi.fn(), isPending: false };
  return {
    useAppUsers: () => ({ data: { items: [{ ...user, roles: ['nurse'] }], page: 1, page_size: 20, has_more: false } }),
    useEmailLinks: () => ({ data: [] }),
    useAppUser: () => ({ data: user }),
    useAppRules: () => ({ data: undefined }),
    useAppUserMutations: () => ({
      action: idle,
      roles: idle,
      workspaceRoles: { mutateAsync: m.setRoles, isPending: false },
      apps: { mutateAsync: m.setApps, isPending: false },
      create: { mutate: m.create, isPending: false },
      update: idle,
      remove: idle,
    }),
    useLoginSettings: () => ({ data: undefined }),
    useSaveLoginSettings: () => idle,
    useWorkspaceLoginSettings: (id: string) => ({ data: id ? ws : undefined, isLoading: false, error: null, refetch: vi.fn() }),
    useSaveWorkspaceLoginSettings: () => ({ mutate: m.saveWs, isPending: false }),
    useWorkspaceRoles: (id: string) => ({ data: id ? roles : undefined, isLoading: false, error: null, refetch: vi.fn() }),
    useWorkspaceRoleMutations: () => ({
      create: { mutate: m.createRole, isPending: false },
      update: idle,
      remove: { mutate: m.removeRole, isPending: false },
      sync: { mutate: m.sync, isPending: false },
    }),
    useWorkspaceAppAuth: (id?: string) => ({ data: id ? wsStatus : undefined }),
    useUserSummary: () => ({ data: summary, isLoading: false, error: null }),
    useAppAuthStatus: (id?: string) => ({ data: id ? { base_id: id, base_title: id } : undefined, isLoading: false, error: null, refetch: vi.fn() }),
    useAppAccessImpact: () => ({ data: undefined, isLoading: false }),
    useChangeAppAccess: () => idle,
  };
});

const baseWs = (): WorkspaceLoginSettings => ({
  signup_enabled: true,
  require_email_verification: true,
  sender_name: '',
  verify_invited_users: true,
  verify_added_users: true,
  invite_link_days: 7,
  verify_link_days: 7,
  reset_link_hours: 1,
  min_password_length: 8,
  require_letter_and_digit: false,
  lockout_failures: 0,
  session_days: 30,
  max_devices: 0,
  access_token_minutes: 15,
  token_user_fields: ['email', 'username'],
  token_roles: false,
  templates: [],
  user_profile: { first_name_required: false, last_name_required: false, attributes: [] },
  app_access: 'chosen',
  allowed_origins: ['https://clinic.example.com'],
  default_roles: [],
  anonymous_for_signed_in: true,
  shared_saved: false,
});

beforeEach(() => {
  vi.clearAllMocks();
  ws = baseWs();
  roles = {
    roles: [
      { name: 'nurse', default: false, missing: [] },
      { name: 'doctor', description: 'Sees every patient', default: true, missing: [{ base_id: 'b2', title: 'Billing' }] },
    ],
    apps: [
      { base_id: 'b1', title: 'Patients' },
      { base_id: 'b2', title: 'Billing' },
    ],
    unreachable: [],
  };
  user = {
    id: 'u1',
    email: 'maya@clinic.example',
    first_name: 'Maya',
    status: 'active',
    email_verified: true,
    sessions: [],
    app_access: 'chosen',
    apps: [
      { base_id: 'b1', title: 'Patients', access: true, roles: ['nurse'] },
      { base_id: 'b2', title: 'Billing', access: false, roles: ['nurse'] },
    ],
  };
  summary = [
    { base_id: 'b1', title: 'Patients', access: true, roles: ['nurse'], read_write: 2, read_only: 1, own: false },
    { base_id: 'b2', title: 'Billing', access: false, roles: ['nurse'], read_write: 0, read_only: 2, own: false },
  ];
});

const inRouter = (ui: React.ReactElement, path = '/workspace/w1/developer') => render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);

describe('Workspace App users', () => {
  const openPanel = () => {
    inRouter(<UsersScreen baseId="" workspaceId="w1" workspaceTitle="City Clinic" />);
    fireEvent.click(screen.getByText('Maya'));
    return screen.getByRole('dialog', { name: 'App user' });
  };

  it('lists users with their roles in any app', () => {
    inRouter(<UsersScreen baseId="" workspaceId="w1" workspaceTitle="City Clinic" />);
    expect(screen.getByRole('columnheader', { name: 'Roles' })).toBeInTheDocument();
    expect(screen.getByText('nurse')).toBeInTheDocument();
  });

  it('gives a role in every app from one list', () => {
    const panel = openPanel();
    expect(within(panel).getByText('One list for all bases')).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Role doctor' }));
    expect(m.setRoles).not.toHaveBeenCalled();
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }));
    expect(m.setRoles).toHaveBeenCalledWith({ id: 'u1', req: { roles: ['nurse', 'doctor'] } });
  });

  it('warns when the roles differ between apps', () => {
    user.apps[1].roles = [];
    const panel = openPanel();
    expect(within(panel).getByText(/different roles in different apps/)).toBeInTheDocument();
  });

  it('says what the user can do in each base, with the bases whose API is off', () => {
    const panel = openPanel();
    const list = within(panel).getByRole('list', { name: 'What this user can do' });
    expect(within(list).getByText('Read and write 2 tables, read 1')).toBeInTheDocument();
    expect(within(list).getByText('No access to this app')).toBeInTheDocument();
    expect(within(list).getByText('API off')).toBeInTheDocument();
  });

  it('adds a user with workspace roles and the apps chosen, without a base', () => {
    ws.default_roles = ['doctor'];
    inRouter(<UsersScreen baseId="" workspaceId="w1" workspaceTitle="City Clinic" />);
    fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
    const modal = screen.getByRole('dialog', { name: /Add an app user/ });
    fireEvent.change(within(modal).getByRole('textbox', { name: /Email/ }), { target: { value: 'new@clinic.example' } });
    expect(within(modal).getByText('None until chosen.')).toBeInTheDocument();
    expect(within(modal).getByRole('button', { name: /Pharmacy/ })).toBeDisabled();
    fireEvent.click(within(modal).getByRole('button', { name: 'Patients' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Send invite' }));
    const req = m.create.mock.calls[0][0];
    expect(req).toMatchObject({ email: 'new@clinic.example', invite: true, roles: ['doctor'], base_ids: ['b1'] });
    expect(req.base_id).toBeUndefined();
  });
});

describe('Workspace Login settings', () => {
  it('proposes the settings moved from each base until saved, and saves all three together', () => {
    inRouter(<LoginSettingsScreen baseId="" workspaceId="w1" workspaceTitle="City Clinic" />);
    expect(screen.getAllByText(/Each base still uses its own value/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('checkbox', { name: 'New users get nurse' }));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    expect(m.saveWs).toHaveBeenCalledWith(
      { allowed_origins: ['https://clinic.example.com'], default_roles: ['nurse'], anonymous_for_signed_in: true },
      expect.anything(),
    );
  });

  it('chooses what the access token holds, and warns before roles are put in it', () => {
    ws.user_profile.attributes = [{ name: 'department', required: false, signup: true }];
    inRouter(<LoginSettingsScreen baseId="" workspaceId="w1" workspaceTitle="City Clinic" />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email in the access token' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'department in the access token' }));
    expect(screen.queryByText(/have no roles in their token yet/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Roles in the access token' }));
    expect(screen.getByText(/have no roles in their token yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    expect(m.saveWs).toHaveBeenCalledWith({ token_user_fields: ['attribute:department', 'username'], token_roles: true }, expect.anything());
  });

  it('can leave every detail out of the access token', () => {
    inRouter(<LoginSettingsScreen baseId="" workspaceId="w1" workspaceTitle="City Clinic" />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email in the access token' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Username in the access token' }));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    expect(m.saveWs).toHaveBeenCalledWith({ token_user_fields: [] }, expect.anything());
  });

  it('takes a removed attribute out of the access token', () => {
    ws.user_profile.attributes = [{ name: 'department', required: false, signup: true }];
    ws.token_user_fields = ['attribute:department', 'email'];
    inRouter(<LoginSettingsScreen baseId="" workspaceId="w1" workspaceTitle="City Clinic" />);
    fireEvent.click(screen.getByRole('tab', { name: 'User profile' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove department' }));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    expect(m.saveWs).toHaveBeenCalledWith(
      { token_user_fields: ['email'], user_profile: { first_name_required: false, last_name_required: false, attributes: [] } },
      expect.anything(),
    );
  });

  it('has a Redirects & origins tab with the workspace origins', () => {
    ws.shared_saved = true;
    inRouter(<LoginSettingsScreen baseId="" workspaceId="w1" workspaceTitle="City Clinic" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Redirects & origins' }));
    expect(screen.getByText('Moved from each base')).toBeInTheDocument();
    expect(screen.getByDisplayValue('https://clinic.example.com')).toBeInTheDocument();
    expect(screen.queryByText(/Each base still uses its own value/)).not.toBeInTheDocument();
  });
});

describe('Workspace Roles & rules', () => {
  it('lists the one list of roles, with where each is missing, and syncs', () => {
    inRouter(<WorkspaceRolesScreen workspaceId="w1" status={wsStatus} />);
    expect(screen.getByText('Missing in Billing')).toBeInTheDocument();
    expect(screen.getByText('New users get this role')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sync' }));
    expect(m.sync).toHaveBeenCalled();
  });

  it('adds a role to every app', () => {
    inRouter(<WorkspaceRolesScreen workspaceId="w1" status={wsStatus} />);
    fireEvent.click(screen.getByRole('button', { name: 'New role' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Role name' }), { target: { value: 'pharmacist' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add role' }));
    expect(m.createRole).toHaveBeenCalledWith({ name: 'pharmacist', description: undefined }, expect.anything());
  });

  it('shows the rules of the base picked, among the bases with app login on', () => {
    inRouter(<WorkspaceRolesScreen workspaceId="w1" status={wsStatus} />, '/workspace/w1/developer/rules?tab=rules&base=b2');
    expect(screen.getByText('rules of b2')).toBeInTheDocument();
    const picker = screen.getByRole('combobox', { name: 'Base' });
    expect(within(picker).queryByRole('option', { name: 'Pharmacy' })).not.toBeInTheDocument();
    fireEvent.change(picker, { target: { value: 'b1' } });
    expect(screen.getByText('rules of b1')).toBeInTheDocument();
  });
});
