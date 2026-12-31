import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import RulesScreen from '../screens/RulesScreen';
import type { AppAuthStatus, AppRules } from '../../../types/developer';

const { service } = vi.hoisted(() => ({
  service: {
    getRules: vi.fn(), updateRules: vi.fn(), updateRole: vi.fn(), updateBaseLoginSettings: vi.fn(), listUsers: vi.fn(), getUser: vi.fn(), setUserRoles: vi.fn(),
  },
}));
vi.mock('../../../service/developerService', () => ({ developerService: service }));
vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }) }));

const { getApi } = vi.hoisted(() => ({ getApi: vi.fn() }));
vi.mock('../../../components/platform/useBaseApi', () => ({ useBaseApi: getApi }));

const own = { read: 'own', write: 'own' } as const;
const rules = (): AppRules => ({
  roles: [
    { name: 'anonymous', builtin: true, default: false, rules: 0 },
    { name: 'authenticated', builtin: true, default: false, rules: 0 },
    { name: 'Admin', builtin: false, default: false, rules: 0 },
    { name: 'User', builtin: false, default: true, rules: 2 },
  ],
  tables: [
    { id: 't1', title: 'Tasks', supported: true, pending: false },
    { id: 't2', title: 'Progress', supported: true, pending: false },
    { id: 't3', title: 'Old', supported: false, pending: false },
  ],
  folders: [],
  cells: { User: { t1: own } },
  folder: {},
  settings: { redirect_urls: [], allowed_origins: [], default_roles: ['User'], anonymous_for_signed_in: true },
});
const users = [
  { id: 'u1', email: 'a@x.io', roles: ['User'] },
  { id: 'u2', email: 'b@x.io' },
  { id: 'u3', email: 'c@x.io' },
];

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <RulesScreen baseId="b1" workspaceId="w1" status={{ base_title: 'Clokify', workspace_title: 'Acme' } as AppAuthStatus} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
const pick = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.resetAllMocks();
  service.getRules.mockImplementation(async () => rules());
  getApi.mockReturnValue({ data: { settings: { user_management: { enabled: true } } } });
  service.listUsers.mockResolvedValue({ items: users, page: 1, page_size: 100, has_more: false });
  service.updateRules.mockImplementation(async () => rules());
});

describe('Roles & rules', () => {
  it('opens on the role new users get, with its users and tables', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'User' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'assigned to 1 user' })).toBeInTheDocument();
    expect(screen.getByText('1 user · 1 table')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'New users get this role' })).toBeChecked();
  });

  it('keeps unsaved rules of every role and saves them together', async () => {
    show();
    fireEvent.change(await screen.findByLabelText('Read for User on Progress'), { target: { value: 'all' } });
    pick(/^Admin/);
    fireEvent.change(screen.getByLabelText('Write for Admin on Tasks'), { target: { value: 'all' } });
    expect(screen.getByText(/^Unsaved rules\./)).toBeInTheDocument();
    pick(/Save rules/);
    await waitFor(() =>
      expect(service.updateRules).toHaveBeenCalledWith('b1', [
        { role: 'User', kind: 'table', target: 't2', read: 'all', write: 'none' },
        { role: 'Admin', kind: 'table', target: 't1', read: 'none', write: 'all' },
      ]),
    );
  });

  it('sets the ticked tables together, but never one that can’t have rules', async () => {
    show();
    fireEvent.click(await screen.findByLabelText('Select all tables'));
    expect(screen.getByText('2 tables selected')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Read for selected tables'), { target: { value: 'all' } });
    expect(screen.getByLabelText('Read for User on Tasks')).toHaveValue('all');
    expect(screen.getByLabelText('Write for User on Tasks')).toHaveValue('own');
    expect(screen.getByLabelText('Read for User on Progress')).toHaveValue('all');
    expect(screen.getByLabelText('Read for User on Old')).toHaveValue('none');
  });

  it('warns when users can change records they can’t see', async () => {
    show();
    const write = await screen.findByLabelText('Write for User on Tasks');
    expect(screen.queryByText(/Read is Own but write is All/)).not.toBeInTheDocument();
    fireEvent.change(write, { target: { value: 'all' } });
    expect(screen.getByText(/Read is Own but write is All/)).toBeInTheDocument();
    expect(screen.getByText(/A rule covers whole records/)).toBeInTheDocument();
  });

  it('filters to tables with access, and has no Own for Anonymous', async () => {
    show();
    await screen.findByText('Progress');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Only with access' }));
    expect(screen.queryByText('Progress')).not.toBeInTheDocument();
    expect(screen.getByText('Tasks')).toBeInTheDocument();
    pick(/^Anonymous/);
    expect(within(screen.getByLabelText('Read for anonymous on Tasks')).queryByText('Own')).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Anonymous rules also apply/ })).toBeChecked();
  });

  it('keeps unsaved rules when the role is renamed', async () => {
    const renamed = rules();
    renamed.roles[3].name = 'Member';
    renamed.cells = { Member: { t1: own } };
    service.updateRole.mockImplementation(async () => {
      service.getRules.mockResolvedValue(renamed);
      return renamed;
    });
    show();
    fireEvent.change(await screen.findByLabelText('Read for User on Progress'), { target: { value: 'all' } });
    pick(/^Edit$/);
    fireEvent.change(screen.getByDisplayValue('User'), { target: { value: 'Member' } });
    pick(/^Save$/);
    expect(await screen.findByRole('heading', { name: 'Member' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Read for Member on Progress')).toHaveValue('all'));
  });

  it('gives the role to users without one, skipping any who have a role by now', async () => {
    service.getUser.mockImplementation(async (_w: string, _b: string, id: string) => ({ id, roles: id === 'u3' ? ['Admin'] : undefined }));
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Also give to 2 users' }));
    expect(service.setUserRoles).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toHaveTextContent('b@x.io');
    pick(/^Give role$/);
    await waitFor(() => expect(service.setUserRoles).toHaveBeenCalledWith('b1', 'u2', ['User']));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(service.setUserRoles).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['manage_users', 'User management', 'Manages users', /names and emails/],
    ['manage_base', 'Base management', 'Manages base', /Deleting a table deletes its records/],
  ] as const)('lets a custom role have %s after asking, and takes it back at once', async (right, label, badge, warning) => {
    const withRight = (on: boolean) => {
      const r = rules();
      r.roles.forEach((x) => Object.assign(x, { manage_users: false, manage_base: false }, { [right]: on && x.name === 'User' }));
      return r;
    };
    service.getRules.mockResolvedValue(withRight(false));
    service.updateRole.mockImplementation(async (_b: string, _r: string, req: Record<string, boolean>) => withRight(req[right]));
    getApi.mockReturnValue({ data: { settings: { user_management: { enabled: false }, base_management: { enabled: false } } } });
    show();
    fireEvent.click(await screen.findByRole('tab', { name: 'Management' }));
    expect(screen.getAllByRole('switch', { name: /management$/ })).toHaveLength(2);
    fireEvent.click(screen.getByRole('switch', { name: label }));
    expect(service.updateRole).not.toHaveBeenCalled();
    expect(screen.getByText(/everyone who signs up could do this/)).toHaveTextContent(warning);
    pick(/^Allow$/);
    await waitFor(() => expect(service.updateRole).toHaveBeenCalledWith('b1', 'User', { [right]: true }));
    expect(await screen.findByText(new RegExp(`Not in effect yet: turn on ${label} API`))).toBeInTheDocument();
    expect(screen.getByText(badge)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: label }));
    await waitFor(() => expect(service.updateRole).toHaveBeenLastCalledWith('b1', 'User', { [right]: false }));
    pick(/^Authenticated/);
    expect(screen.getByText('Only for custom roles')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: label })).not.toBeInTheDocument();
  });

  it('has no Management tab when the server doesn’t have it', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'User' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Management' })).not.toBeInTheDocument();
  });

  it('marks the counts as partial when there are more users than were read', async () => {
    service.listUsers.mockResolvedValue({ items: users, page: 1, page_size: 100, has_more: true });
    show();
    expect(await screen.findByRole('button', { name: 'assigned to 5+ users' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Also give to/ })).not.toBeInTheDocument();
  });
});
