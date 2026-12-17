import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ExportDownloadPage from '../ExportDownloadPage';
import { rememberReturnPath, takeReturnPath } from '../../utils/returnPath';

const { auth, download } = vi.hoisted(() => ({ auth: { user: null as object | null, loading: false }, download: vi.fn() }));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../service/baseExportService', () => ({ downloadExportJob: download }));

const Where = () => <p>at {useLocation().pathname}</p>;
const open = () =>
  render(
    <MemoryRouter initialEntries={['/exports/job-1']}>
      <Routes>
        <Route path="/exports/:jobId" element={<ExportDownloadPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe('ExportDownloadPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    download.mockReset();
    auth.user = { id: 'u1' };
  });

  it('downloads the export of a signed-in user', async () => {
    download.mockResolvedValue(undefined);
    open();
    await screen.findByText('Your export is downloaded');
    expect(download).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledWith('job-1');
    expect(takeReturnPath()).toBe('/');
  });

  it('says why it failed and can try again', async () => {
    download.mockRejectedValueOnce(new Error('The export has expired')).mockResolvedValueOnce(undefined);
    open();
    await screen.findByText(/The export has expired/);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Your export is downloaded')).toBeTruthy());
  });

  it('asks to log in first and remembers where to return, once', async () => {
    auth.user = null;
    open();
    await screen.findByText('at /login');
    expect(download).not.toHaveBeenCalled();
    expect(takeReturnPath()).toBe('/exports/job-1');
    expect(takeReturnPath()).toBe('/');
  });

  it('never returns to another place', () => {
    for (const path of ['//evil.example.com', '/exports/../x', '/exports/a/b', 'https://evil.example.com/exports/a']) {
      rememberReturnPath(path);
      expect(takeReturnPath()).toBe('/');
    }
  });
});
