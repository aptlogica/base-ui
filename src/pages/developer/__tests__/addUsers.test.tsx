import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import UsersScreen from '../screens/UsersScreen';
import type { CreateAppUsersRequest } from '../../../types/developer';

const createMany = vi.fn();
const profile = { first_name_required: false, last_name_required: false, attributes: [] };

vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../../hooks/useDeveloper', () => ({
  useAppUsers: () => ({ data: { items: [], page: 1, page_size: 20, has_more: false } }),
  useEmailLinks: () => ({ data: [] }),
  useAppUser: () => ({ data: undefined }),
  useAppRules: () => ({ data: undefined }),
  useAppUserMutations: () => ({ create: { mutate: vi.fn(), isPending: false }, createMany: { mutateAsync: createMany } }),
  useLoginSettings: () => ({ data: undefined }),
  useWorkspaceLoginSettings: () => ({ data: { min_password_length: 8, app_access: 'chosen', default_roles: ['nurse'], user_profile: profile } }),
  useWorkspaceRoles: () => ({ data: { roles: [{ name: 'nurse' }] } }),
  useWorkspaceAppAuth: () => ({ data: { bases: [{ base_id: 'b1', title: 'Patients', api_on: true }] } }),
  useUserSummary: () => ({ data: undefined }),
}));

const openSeveral = (text: string) => {
  render(
    <MemoryRouter>
      <UsersScreen baseId="" workspaceId="w1" workspaceTitle="Clinic" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
  fireEvent.click(screen.getByRole('radio', { name: /Several users/ }));
  fireEvent.change(screen.getByRole('textbox', { name: /Emails/ }), { target: { value: text } });
};
const list = (n: number) => Array.from({ length: n }, (_, i) => `u${i}@x.io`);

beforeEach(() => {
  createMany.mockReset();
  createMany.mockImplementation(async (r: CreateAppUsersRequest) => ({ added: r.emails.length, results: r.emails.map((email) => ({ email, status: 'added' })) }));
  profile.first_name_required = false;
});

describe('App users: add several', () => {
  it('sends the emails once each, ten per request, with the same roles and apps', async () => {
    openSeveral(`${list(12).join(', ')};\nU0@x.io`);
    fireEvent.click(screen.getByRole('button', { name: 'Patients' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send 12 invites' }));
    expect(await screen.findByText('12 added, 0 already existed, 0 not added.')).toBeInTheDocument();
    expect(createMany.mock.calls.map(([r]) => r.emails)).toEqual([list(12).slice(0, 10), list(12).slice(10)]);
    expect(createMany.mock.calls[0][0]).toMatchObject({ invite: true, roles: ['nurse'], base_ids: ['b1'] });
    expect(createMany.mock.calls[0][0].password).toBeUndefined();
  });

  it('shows a result per email and tries the failed ones again', async () => {
    createMany.mockResolvedValueOnce({
      added: 1,
      results: [
        { email: 'a@x.io', status: 'added' },
        { email: 'b@x.io', status: 'exists' },
        { email: 'c@x.io', status: 'failed', message: 'Too slow' },
      ],
    });
    openSeveral('a@x.io,b@x.io,c@x.io');
    fireEvent.click(screen.getByRole('radio', { name: /Set a password/ }));
    expect(screen.getByText(/same password/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'long-enough' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add 3 users' }));
    expect(await screen.findByText('1 added, 1 already existed, 1 not added.')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Results' })).getByText('Too slow')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try the failed ones again' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 user' }));
    await waitFor(() => expect(createMany).toHaveBeenCalledTimes(2));
    expect(createMany.mock.calls[1][0]).toMatchObject({ emails: ['c@x.io'], password: 'long-enough' });
  });

  it('stops at a refused request and marks the rest as not added', async () => {
    createMany.mockRejectedValueOnce(new Error('The API is not on'));
    openSeveral(list(12).join('\n'));
    fireEvent.click(screen.getByRole('button', { name: 'Send 12 invites' }));
    expect(await screen.findByText('0 added, 0 already existed, 12 not added.')).toBeInTheDocument();
    expect(createMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['nope, a@x.io', /Not an email address: nope/],
    [list(51).join(','), /At most 50 at a time: this list has 51/],
  ])('refuses a wrong list', (text, message) => {
    openSeveral(text);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Send .*invites?$/ })).toBeDisabled();
  });

  it('is not offered where names are required', () => {
    profile.first_name_required = true;
    openSeveral('a@x.io');
    expect(screen.getByText(/add them one at a time/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send 1 invite' })).toBeDisabled();
  });
});
