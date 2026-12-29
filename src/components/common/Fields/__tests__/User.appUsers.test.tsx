import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { User } from '../User';
import { developerService } from '@/service/developerService';
import { useNavigationStore } from '@/stores/navigationStore';
import { usePeopleStore } from '@/stores/peopleStore';

const STAFF = '11111111-1111-4111-8111-111111111111';
const APP = 'app_user:22222222-2222-4222-8222-222222222222';
const GONE = 'app_user:44444444-4444-4444-8444-444444444444';

vi.mock('@/service/developerService', () => ({ developerService: { lookupPeople: vi.fn(), searchPeople: vi.fn() } }));
vi.mock('@/hooks/useApi', () => ({
  useGetTenantUsers: () => ({
    data: [{ id: '11111111-1111-4111-8111-111111111111', display_name: 'Asha Rao', status: 'active', email_verified: true }],
    isLoading: false,
    error: null,
  }),
}));

const lookup = vi.mocked(developerService.lookupPeople);
const search = vi.mocked(developerService.searchPeople);
const ben = { ref: APP, id: 'a', type: 'app_user' as const, name: 'Ben Lee', email: 'ben@example.com' };

describe('app users in a user field', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
    usePeopleStore.getState().clear();
    useNavigationStore.setState({ selectedBaseId: 'b1' });
    lookup.mockResolvedValue([ben]);
    search.mockResolvedValue({ items: [ben], has_more: false });
  });

  it('offers only SereniBase users unless the field says otherwise', async () => {
    render(<User value={null} onChange={vi.fn()} />);
    await userEvent.click(screen.getByRole('button'));
    expect(await screen.findByLabelText('Select Asha Rao')).toBeInTheDocument();
    expect(search).not.toHaveBeenCalled();
  });

  it('offers only app users and stores them with their mark', async () => {
    const onChange = vi.fn();
    render(<User value={null} onChange={onChange} config={{ userSource: 'app' }} />);
    await userEvent.click(screen.getByRole('button'));
    await userEvent.click(await screen.findByLabelText('Select Ben Lee (ben@example.com)'));
    expect(onChange).toHaveBeenCalledWith(APP);
    expect(screen.queryByLabelText('Select Asha Rao')).not.toBeInTheDocument();
    expect(await screen.findByText('Ben Lee')).toBeInTheDocument();
  });

  it('offers both, searches app users on the server and reads more pages', async () => {
    search.mockResolvedValue({ items: [ben], has_more: true });
    render(<User value={null} onChange={vi.fn()} config={{ userSource: 'both', allowMultiple: true }} />);
    await userEvent.click(screen.getByRole('button'));
    expect(await screen.findByText('App user · ben@example.com')).toBeInTheDocument();
    expect(screen.getByLabelText('Select Asha Rao')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Show more app users'));
    await vi.waitFor(() => expect(search).toHaveBeenCalledWith('b1', '', 2));
    await userEvent.type(screen.getByLabelText('Search users'), 'be');
    await vi.waitFor(() => expect(search).toHaveBeenLastCalledWith('b1', 'be', 1));
  });

  it('keeps showing users who are gone, so a change does not drop them unnoticed', async () => {
    const onChange = vi.fn();
    render(<User value={`${STAFF},${APP},${GONE}`} onChange={onChange} config={{ userSource: 'both', allowMultiple: true }} />);
    expect(await screen.findByText('Ben Lee')).toBeInTheDocument();
    expect(screen.getByText('Unknown user')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Remove Unknown user'));
    expect(onChange).toHaveBeenCalledWith([STAFF, APP]);
  });

  it('says why no app users are listed', async () => {
    search.mockRejectedValue(new Error('no answer'));
    render(<User value={null} onChange={vi.fn()} config={{ userSource: 'app' }} />);
    await userEvent.click(screen.getByRole('button'));
    expect(await screen.findByText(/App users can't be read right now: no answer/)).toBeInTheDocument();
  });
});
