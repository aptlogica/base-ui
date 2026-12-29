import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AuditUser } from '../AuditUser';
import { AuditCreatedBy } from '../AuditCreatedBy';
import { AuditLastModifiedBy } from '../AuditLastModifiedBy';
import { developerService } from '@/service/developerService';
import { useNavigationStore } from '@/stores/navigationStore';
import { usePeopleStore } from '@/stores/peopleStore';

vi.mock('@/service/developerService', () => ({ developerService: { lookupPeople: vi.fn() } }));

const lookup = vi.mocked(developerService.lookupPeople);
const STAFF = '11111111-1111-4111-8111-111111111111';
const APP = 'app_user:22222222-2222-4222-8222-222222222222';
const KEY = 'api_key:33333333-3333-4333-8333-333333333333';
const GONE = 'app_user:44444444-4444-4444-8444-444444444444';

describe('who created or changed a record', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePeopleStore.getState().clear();
    useNavigationStore.setState({ selectedBaseId: 'b1' });
    lookup.mockResolvedValue([
      { ref: STAFF, id: 'u', type: 'serenibase_user', name: 'Asha Rao', avatar: 'a.png' },
      { ref: APP, id: 'a', type: 'app_user', name: 'Ben Lee' },
      { ref: KEY, id: 'k', type: 'api_key', name: 'Import' },
    ]);
  });

  it('names the person the record holds, whoever looks at it', async () => {
    sessionStorage.setItem('user_display_name', 'Viewer');
    render(<AuditCreatedBy value={STAFF} />);
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect((screen.getByAltText('Profile') as HTMLImageElement).src).toContain('a.png');
    expect(screen.queryByText('Viewer')).not.toBeInTheDocument();
  });

  it('names app users and API keys, with one request for all of them', async () => {
    render(
      <>
        <AuditCreatedBy value={APP} />
        <AuditLastModifiedBy value={KEY} />
        <AuditUser value={APP} />
      </>,
    );
    expect(await screen.findAllByText('Ben Lee')).toHaveLength(2);
    expect(screen.getAllByTitle('Ben Lee (App user)')).toHaveLength(2);
    expect(screen.getAllByText('BL')).toHaveLength(2);
    expect(screen.getByTitle('Import (API key)')).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith('b1', [APP, KEY]);
  });

  it('says so when the person is gone', async () => {
    render(<AuditUser value={GONE} />);
    expect(await screen.findByText('Unknown user')).toBeInTheDocument();
  });

  it('keeps the kind of person when names cannot be read', async () => {
    lookup.mockRejectedValue(new Error('no answer'));
    render(<AuditUser value={KEY} />);
    await vi.waitFor(() => expect(lookup).toHaveBeenCalled());
    expect(screen.getByText('API key')).toBeInTheDocument();
  });

  it('shows the placeholder for a record without one', () => {
    render(<AuditCreatedBy />);
    expect(screen.getByText('Created by...')).toBeInTheDocument();
    expect(lookup).not.toHaveBeenCalled();
  });
});
