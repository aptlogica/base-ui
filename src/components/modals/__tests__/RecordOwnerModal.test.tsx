import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import RecordOwnerModal from '../RecordOwnerModal';
import { developerService } from '@/service/developerService';
import { useNavigationStore } from '@/stores/navigationStore';
import { usePeopleStore } from '@/stores/peopleStore';

vi.mock('@/service/developerService', () => ({
  developerService: { lookupPeople: vi.fn(async () => []), searchPeople: vi.fn(), getRecordOwner: vi.fn(), setRecordOwner: vi.fn() },
}));
vi.mock('@/hooks/useApi', () => ({ useGetTenantUsers: () => ({ data: [], isLoading: false, error: null }) }));
const success = vi.fn();
vi.mock('../../common/Toast', () => ({ useToast: () => ({ success, error: vi.fn() }) }));

const svc = vi.mocked(developerService);
const id = '22222222-2222-4222-8222-222222222222';
const ben = { ref: `app_user:${id}`, id, type: 'app_user' as const, name: 'Ben Lee' };

describe('RecordOwnerModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
    usePeopleStore.getState().clear();
    useNavigationStore.setState({ selectedBaseId: 'b1' });
    svc.searchPeople.mockResolvedValue({ items: [ben], has_more: false });
    svc.setRecordOwner.mockResolvedValue(undefined);
  });

  const open = (onClose = vi.fn()) => {
    render(<RecordOwnerModal baseId="b1" tableId="t1" rowKey="r1" onClose={onClose} />);
    return onClose;
  };

  it('gives a record without an owner to an app user', async () => {
    svc.getRecordOwner.mockResolvedValue({ owner: null });
    const onClose = open();
    await userEvent.click(await screen.findByText('No owner. Select an app user...'));
    await userEvent.click(await screen.findByLabelText('Select Ben Lee'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(svc.setRecordOwner).toHaveBeenCalledWith('b1', 't1', ['r1'], id);
    expect(onClose).toHaveBeenCalled();
  });

  it('takes the owner away', async () => {
    svc.getRecordOwner.mockResolvedValue({ owner: ben });
    open();
    expect(await screen.findByText('Ben Lee')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(screen.getByLabelText('Remove Ben Lee'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(svc.setRecordOwner).toHaveBeenCalledWith('b1', 't1', ['r1'], null);
  });

  it('stays open and says why when the owner is refused', async () => {
    svc.getRecordOwner.mockResolvedValue({ owner: ben });
    svc.setRecordOwner.mockRejectedValue(new Error('no app user with this ID can use this app'));
    const onClose = open();
    await userEvent.click(await screen.findByLabelText('Remove Ben Lee'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no app user with this ID');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cannot save when the owner could not be read', async () => {
    svc.getRecordOwner.mockRejectedValue(new Error('The record doesn’t exist.'));
    open();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
