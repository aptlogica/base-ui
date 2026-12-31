import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ApiAccessPanel from '../ApiAccessPanel';

const { save, rules } = vi.hoisted(() => ({
  save: vi.fn(),
  rules: {
    roles: [
      { name: 'anonymous', builtin: true, default: false, rules: 0 },
      { name: 'editor', builtin: false, default: false, rules: 1 },
    ],
    tables: [{ id: 't1', title: 'Orders', supported: true, pending: false }],
    folders: [],
    cells: { editor: { t1: { read: 'all', write: 'none' } } },
    folder: {},
    settings: { redirect_urls: [], allowed_origins: [], default_roles: [], anonymous_for_signed_in: true },
  },
}));
vi.mock('../../../common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../../../hooks/useWorkspaceAccess', () => ({ useWorkspaceAccess: () => ({ isAdmin: true }) }));
vi.mock('../../../../hooks/useDeveloper', async (original) => ({
  ...(await original<object>()),
  useAppAuthStatus: () => ({ data: { state: 'on' } }),
  useAppRules: () => ({ data: rules }),
  useSaveRules: () => ({ mutate: save, isPending: false }),
}));

const show = () =>
  render(
    <MemoryRouter initialEntries={['/workspace/w1/base/b1']}>
      <Routes>
        <Route path="/workspace/:workspaceId/base/:baseId" element={<ApiAccessPanel table={{ id: 't1', title: 'Orders' }} />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Table settings: API access', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows each role’s rules, without Own for Anonymous', () => {
    show();
    expect(screen.getByLabelText('Read for editor')).toHaveValue('all');
    expect(within(screen.getByLabelText('Read for Anonymous')).queryByRole('option', { name: 'Own' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save rules' })).toBeNull();
  });

  it('saves only what changed', () => {
    show();
    fireEvent.change(screen.getByLabelText('Write for editor'), { target: { value: 'own' } });
    expect(screen.getByText(/^Unsaved rules for Orders\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save rules' }));
    expect(save.mock.calls[0][0]).toEqual([{ role: 'editor', kind: 'table', target: 't1', read: 'all', write: 'own' }]);
  });

  it('takes the change back with Discard', () => {
    show();
    fireEvent.change(screen.getByLabelText('Write for editor'), { target: { value: 'all' } });
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.getByLabelText('Write for editor')).toHaveValue('none');
  });
});
