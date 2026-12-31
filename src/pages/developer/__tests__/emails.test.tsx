import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import UsersScreen from '../screens/UsersScreen';
import LoginSettingsScreen from '../screens/LoginSettingsScreen';
import type { AppAuthStatus, AppUserDetail, EmailLinkApp, LoginSettings } from '../../../types/developer';

const action = vi.fn();
const save = vi.fn();
const create = vi.fn();
let user: AppUserDetail;
let links: EmailLinkApp[] = [];

const settings: LoginSettings = {
  workspace: {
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
    templates: [{ kind: 'reset_password', subject: 'Reset', body_html: '{{link}} works for {{expires_in}}', custom: false }],
    user_profile: { first_name_required: false, last_name_required: false, attributes: [] },
    app_access: 'every_app',
    allowed_origins: [],
    default_roles: [],
    anonymous_for_signed_in: true,
    shared_saved: false,
  },
  base: { redirect_urls: [], allowed_origins: [], default_roles: [], anonymous_for_signed_in: true },
};

vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../../hooks/useDeveloper', () => {
  const idle = { mutate: vi.fn(), isPending: false };
  return {
    useAppUsers: () => ({ data: { items: [user], page: 1, page_size: 20, has_more: false } }),
    useEmailLinks: () => ({ data: links }),
    useAppUser: () => ({ data: user }),
    useAppRules: () => ({ data: { roles: [{ name: 'authenticated', builtin: true }, { name: 'editor' }, { name: 'viewer' }] } }),
    useAppUserMutations: () => ({ action: { mutate: action, isPending: false }, roles: idle, workspaceRoles: idle, apps: idle, create: { mutate: create, isPending: false }, update: idle, remove: idle }),
    useAppAccessImpact: () => ({ data: undefined, isLoading: false }),
    useChangeAppAccess: () => idle,
    useWorkspaceLoginSettings: () => ({ data: undefined }),
    useSaveWorkspaceLoginSettings: () => ({ mutate: vi.fn(), isPending: false }),
    useWorkspaceRoles: () => ({ data: undefined }),
    useWorkspaceAppAuth: () => ({ data: undefined }),
    useUserSummary: () => ({ data: undefined }),
    useLoginSettings: () => ({ data: settings }),
    useSaveLoginSettings: () => ({ mutate: save, isPending: false }),
  };
});

const status = { base_title: 'Sales', workspace_title: 'Acme', app_login: { other_bases_on: 0 } } as AppAuthStatus;

const openUser = (u: Partial<AppUserDetail>) => {
  user = { id: 'u1', email: 'a@b.co', status: 'pending', email_verified: false, sessions: [], apps: [], app_access: 'every_app', ...u };
  render(
    <MemoryRouter>
      <UsersScreen baseId="b1" workspaceId="w1" status={status} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('a@b.co'));
};
const button = (name: string) => screen.queryByRole('button', { name });

beforeEach(() => {
  vi.clearAllMocks();
  links = [];
});

describe('App users: emails', () => {
  it.each([
    ['invite', true, false],
    ['signup', false, true],
    [undefined, true, true],
  ] as const)('offers the right email to a pending user (%s)', (pending_reason, invite, verification) => {
    openUser({ pending_reason });
    expect(!!button('Send invite again')).toBe(invite);
    expect(!!button('Send verification again')).toBe(verification);
  });

  it('says when the last email failed and sends it again', () => {
    openUser({ last_email: { kind: 'verify_email', status: 'failed', at: new Date().toISOString() } });
    expect(screen.getByText(/Verification email could not be sent/)).toBeInTheDocument();
    fireEvent.click(button('Send again')!);
    expect(action.mock.calls[0][0]).toEqual({ id: 'u1', action: 'resend-verification' });
  });

  it('does not offer an invite to a user who already joined', () => {
    openUser({ status: 'active', last_email: { kind: 'invite', status: 'failed', at: new Date().toISOString() } });
    expect(screen.getByText(/Invite could not be sent/)).toBeInTheDocument();
    expect(button('Send again')).toBeNull();
  });

  it.each([
    ['active', false, true],
    ['active', true, false],
    ['blocked', false, false],
  ] as const)('shows the email state apart from the status (%s, verified: %s)', (status, email_verified, resend) => {
    openUser({ status, email_verified });
    expect(screen.getByRole('columnheader', { name: 'Email verified' })).toBeInTheDocument();
    // In the table and in the panel
    expect(screen.getAllByText(email_verified ? 'Verified' : 'Not verified')).toHaveLength(2);
    expect(!!button('Send verification again')).toBe(resend);
  });

  it('shows a queued email', () => {
    openUser({ last_email: { kind: 'invite', status: 'queued', at: new Date().toISOString() } });
    expect(screen.getByText(/Invite is waiting to be sent/)).toBeInTheDocument();
  });
});

describe('App users: the app an email opens', () => {
  const sales = { base_id: 'b1', title: 'Sales', url: 'https://sales.example.com/auth', access: true };
  const shop = { base_id: 'b2', title: 'Shop', url: 'https://shop.example.com/auth', access: false };
  const openInWorkspace = (u: Partial<AppUserDetail>) => {
    user = { id: 'u1', email: 'a@b.co', status: 'active', email_verified: true, sessions: [], apps: [], app_access: 'chosen', ...u } as AppUserDetail;
    render(
      <MemoryRouter>
        <UsersScreen baseId="" workspaceId="w1" workspaceTitle="Acme" />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('a@b.co'));
  };

  it('shows the address before sending', () => {
    links = [sales];
    openUser({ status: 'active' });
    expect(screen.getByText(sales.url)).toBeInTheDocument();
    expect(screen.queryByLabelText('App the email link opens')).toBeNull();
    fireEvent.click(button('Send password reset')!);
    expect(action.mock.calls[0][0]).toEqual({ id: 'u1', action: 'password-reset' });
  });

  it('starts with the first app and sends the one picked', () => {
    links = [sales, shop];
    openInWorkspace({});
    fireEvent.click(button('Send password reset')!);
    expect(action.mock.calls[0][0]).toMatchObject({ linkBaseId: 'b1' });

    fireEvent.change(screen.getByLabelText('App the email link opens'), { target: { value: 'b2' } });
    expect(screen.getByText(shop.url)).toBeInTheDocument();
    expect(screen.getByText(/has no access to Shop/)).toBeInTheDocument();
    fireEvent.click(button('Send password reset')!);
    expect(action.mock.calls[1][0]).toMatchObject({ linkBaseId: 'b2' });
  });

  it('sends no address with an action that sends no email', () => {
    links = [sales, shop];
    openInWorkspace({ status: 'pending' });
    fireEvent.click(button('Activate now')!);
    expect(action.mock.calls[0][0]).toEqual({ id: 'u1', action: 'activate' });
  });
});

describe('Login settings: redirect addresses', () => {
  const open = (redirect_urls: string[]) => {
    settings.base = { ...settings.base, redirect_urls };
    render(
      <MemoryRouter>
        <LoginSettingsScreen baseId="b1" workspaceId="w1" status={status} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('This base'));
  };
  afterEach(() => {
    settings.base = { ...settings.base, redirect_urls: [] };
  });

  it('marks the address used in emails and lets another take its place', () => {
    open(['https://one.example.com', 'https://two.example.com']);
    expect(screen.getAllByText('Used in emails')).toHaveLength(1);
    fireEvent.click(button('Use in emails')!);
    fireEvent.click(button('Save changes')!);
    expect(save.mock.calls[0][0].base).toEqual({ redirect_urls: ['https://two.example.com', 'https://one.example.com'] });
  });

  it('warns about a saved http address and refuses a new one', () => {
    open(['http://old.example.com/auth', 'http://localhost:3000/auth']);
    expect(screen.getAllByText(/Not encrypted/)).toHaveLength(1);
    expect(screen.queryByText(/allowed only for localhost/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Redirect address 2'), { target: { value: 'http://localhost.example.com' } });
    expect(screen.getByText(/allowed only for localhost/)).toBeInTheDocument();
  });
});

describe('App users: add with a role', () => {
  it('starts with the default roles and sends the ones chosen', () => {
    settings.base = { ...settings.base, default_roles: ['viewer'] };
    user = { id: 'u1', email: 'a@b.co', status: 'active', email_verified: true, sessions: [], apps: [], app_access: 'every_app' };
    render(
      <MemoryRouter>
        <UsersScreen baseId="b1" workspaceId="w1" status={status} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /add user/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Set a password/ }));
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'new@b.co' } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'long-enough' } });
    expect(screen.getByRole('checkbox', { name: 'viewer' })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'viewer' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'editor' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Add user' }).at(-1)!);
    expect(create.mock.calls[0][0]).toMatchObject({ email: 'new@b.co', base_id: 'b1', roles: ['editor'] });
    settings.base = { ...settings.base, default_roles: [] };
  });
});

describe('Login settings: emails', () => {
  it('saves only the changed email settings and previews the lifetime', () => {
    render(
      <MemoryRouter>
        <LoginSettingsScreen baseId="b1" workspaceId="w1" status={status} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('Emails'));
    fireEvent.change(screen.getByLabelText('Reset link hours'), { target: { value: '100' } });
    fireEvent.click(screen.getByLabelText('Mark invited users as verified'));
    fireEvent.click(screen.getByLabelText('Mark added users as verified'));

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByTitle('Email preview')).toHaveAttribute('srcdoc', expect.stringContaining('# works for 3 days'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    fireEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(save.mock.calls[0][0]).toEqual({ workspace: { verify_invited_users: false, verify_added_users: false, reset_link_hours: 72 }, base: undefined });
  });
});
