import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StorageScreen from '../screens/StorageScreen';
import type { AppAuthStatus } from '../../../types/developer';

const { removeFolder, setFolderPublic, refetch, toastError, settings } = vi.hoisted(() => ({
  removeFolder: vi.fn(),
  setFolderPublic: vi.fn(),
  refetch: vi.fn(),
  toastError: vi.fn(),
  settings: {
    enabled: true, allow_upload: true, allow_download: true, allow_delete: true, max_file_mb: 10, allowed_types: [],
    folders: [{ name: 'docs', created_at: '2026-12-16T00:00:00Z', file_count: 2, pending: false }],
  },
}));

vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: toastError }) }));
vi.mock('../../../hooks/useDeveloper', () => {
  const idle = { mutate: vi.fn(), isPending: false };
  return {
    useStorageSettings: () => ({ data: settings, isLoading: false, error: null, refetch }),
    useStorageMutations: () => ({ update: idle, addFolder: idle, setFolderPublic: { mutate: setFolderPublic, isPending: false }, removeFolder: { mutate: removeFolder, isPending: false } }),
  };
});

const status = { base_title: 'Sales', api: { base_path: '/api/v1/bs_1' } } as unknown as AppAuthStatus;
type Options = { onSuccess: () => void; onError: (e: Error) => void };

const deleteDocs = () => {
  render(<MemoryRouter><StorageScreen baseId="b1" status={status} /></MemoryRouter>);
  fireEvent.click(screen.getByLabelText('Delete docs'));
  fireEvent.click(screen.getByRole('button', { name: 'Delete folder' }));
};

describe('StorageScreen', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks again before it deletes a folder with its files', async () => {
    removeFolder.mockImplementationOnce((_v: object, o: Options) => o.onError(Object.assign(new Error('has files'), { code: 'folder_not_empty' })));
    deleteDocs();
    expect(removeFolder).toHaveBeenLastCalledWith({ name: 'docs', force: false }, expect.anything());
    await screen.findByText('This folder has 2 files. Deleting it also deletes them for good.');
    expect(removeFolder).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Delete folder and files' }));
    expect(removeFolder).toHaveBeenLastCalledWith({ name: 'docs', force: true }, expect.anything());
    expect(toastError).not.toHaveBeenCalled();
  });

  it('shows other errors', async () => {
    removeFolder.mockImplementationOnce((_v: object, o: Options) => o.onError(new Error('No such folder')));
    deleteDocs();
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('No such folder'));
    expect(screen.queryByText(/for good/)).toBeNull();
  });

  it('warns before it makes a folder public', () => {
    render(<MemoryRouter><StorageScreen baseId="b1" status={status} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('switch', { name: 'Public folder docs' }));
    expect(screen.getByText(/Anyone on the internet can open the files/)).toBeTruthy();
    expect(setFolderPublic).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Make public' }));
    expect(setFolderPublic).toHaveBeenCalledWith({ name: 'docs', isPublic: true }, expect.anything());
  });

  it('allows files up to 32 MB', () => {
    render(<MemoryRouter><StorageScreen baseId="b1" status={status} /></MemoryRouter>);
    const input = screen.getByLabelText('Largest file in MB') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '500' } });
    expect(input.value).toBe('32');
  });
});
