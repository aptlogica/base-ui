import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppAccessCard } from '../screens/AppAccessCard';
import UsersScreen from '../screens/UsersScreen';
import type { AppAccessImpact, AppAuthStatus, AppUserDetail, LoginSettings } from '../../../types/developer';

const change = vi.fn();
const setApps = vi.fn();
let impact: AppAccessImpact | undefined;
let user: AppUserDetail;
let appAccess: LoginSettings['workspace']['app_access'] = 'chosen';

vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../../hooks/useDeveloper', () => {
  const idle = { mutate: vi.fn(), isPending: false };
  return {
    useAppAccessImpact: (_ws: string, value: string | null) => ({ data: value ? impact : undefined, isLoading: false }),
    useChangeAppAccess: () => ({ mutate: change, isPending: false }),
    useAppUsers: () => ({ data: { items: [user], page: 1, page_size: 20, has_more: false } }),
    useEmailLinks: () => ({ data: [] }),
    useAppUser: () => ({ data: user }),
    useAppRules: () => ({ data: { roles: [] } }),
    useAppUserMutations: () => ({ action: idle, roles: idle, workspaceRoles: idle, apps: { mutateAsync: setApps, isPending: false }, create: idle, update: idle, remove: idle }),
    useWorkspaceLoginSettings: () => ({ data: undefined }),
    useSaveWorkspaceLoginSettings: () => ({ mutate: vi.fn(), isPending: false }),
    useWorkspaceRoles: () => ({ data: undefined }),
    useWorkspaceAppAuth: () => ({ data: undefined }),
    useUserSummary: () => ({ data: undefined }),
    useLoginSettings: () => ({ data: { workspace: { app_access: appAccess }, base: { default_roles: [] } } }),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  appAccess = 'chosen';
  impact = {
    value: 'chosen',
    apps: [
      { base_id: 'b1', title: 'Sales', lose: 0 },
      { base_id: 'b2', title: 'Support', lose: 3 },
    ],
    users: 5,
    partial: false,
    lose_all: 1,
    lose_some: 3,
  };
});

const card = (value: 'every_app' | 'chosen' = 'every_app', job?: Parameters<typeof AppAccessCard>[0]['job']) =>
  render(<AppAccessCard baseId="b1" workspaceId="w1" value={value} job={job} />);

describe('App access setting', () => {
  it('says who a stricter value locks out before changing it', () => {
    card();
    fireEvent.click(screen.getByRole('radio', { name: /Only apps the user was given/ }));
    expect(screen.getByText(/would lose access to at least one app/)).toBeInTheDocument();
    expect(screen.getByText('3 users lose access')).toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
  });

  it('can give current users access first', () => {
    card();
    fireEvent.click(screen.getByRole('radio', { name: /Only apps the user was given/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Give current users access, then change' }));
    expect(change.mock.calls[0][0]).toEqual({ value: 'chosen', giveCurrentUsersAccess: true });
  });

  it('can change at once', () => {
    card();
    fireEvent.click(screen.getByRole('radio', { name: /Only apps the user was given/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Change now' }));
    expect(change.mock.calls[0][0]).toEqual({ value: 'chosen', giveCurrentUsersAccess: false });
  });

  it('changes to every app without counting', () => {
    card('chosen');
    fireEvent.click(screen.getByRole('radio', { name: /Every app/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(change.mock.calls[0][0]).toEqual({ value: 'every_app', giveCurrentUsersAccess: false });
  });

  it('offers "only apps with a role" now that roles are the workspace\'s', () => {
    card();
    const withRole = screen.getByRole('radio', { name: /Only apps where the user has a role/ });
    expect(withRole).toBeEnabled();
    fireEvent.click(withRole);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows a running job and locks the choice', () => {
    card('every_app', { state: 'running', target: 'chosen', users: 40 });
    expect(screen.getByText(/40 users so far/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Only apps the user was given/ })).toBeDisabled();
  });

  it('offers to try a failed job again', () => {
    card('every_app', { state: 'failed', target: 'chosen', users: 12, error: 'Login service unreachable' });
    expect(screen.getByText(/stopped after 12 users/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('dialog', { name: /Change App access/ })).toBeInTheDocument();
  });
});

describe('App users: apps', () => {
  const status = { base_title: 'Sales', workspace_title: 'Acme', app_login: { other_bases_on: 1 } } as AppAuthStatus;
  const open = (u: Partial<AppUserDetail>) => {
    user = {
      id: 'u1',
      email: 'a@b.co',
      status: 'active',
      email_verified: true,
      sessions: [],
      has_access: false,
      app_access: appAccess,
      apps: [
        { base_id: 'b1', title: 'Sales', access: false, roles: [] },
        { base_id: 'b2', title: 'Support', access: true, roles: [] },
      ],
      ...u,
    };
    render(
      <MemoryRouter>
        <UsersScreen baseId="b1" workspaceId="w1" status={status} />
      </MemoryRouter>,
    );
  };

  it('marks users without access to this app', () => {
    open({});
    expect(screen.getByText('No access to this app')).toBeInTheDocument();
  });

  it('does not mark anyone while every app is open', () => {
    appAccess = 'every_app';
    open({});
    expect(screen.queryByText('No access to this app')).toBeNull();
  });

  it('gives and takes apps', () => {
    open({});
    fireEvent.click(screen.getByText('a@b.co'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Access to Sales' }));
    expect(setApps).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Access to Support' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(setApps.mock.calls[0][0]).toEqual({ id: 'u1', baseIds: ['b1'] });
  });
});
