import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DocumentationScreen from '../screens/DocumentationScreen';
import OverviewScreen from '../screens/OverviewScreen';
import type { AppAuthStatus } from '../../../types/developer';

const s = vi.hoisted(() => ({ get: vi.fn(), link: vi.fn(), create: vi.fn(), setPrivate: vi.fn(), toastError: vi.fn() }));
vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: s.toastError, warning: vi.fn() }) }));
vi.mock('../../../service/clientService', () => ({
  getApiOrigin: () => 'https://api.example.com',
  getBaseApiService: s.get,
  getDocsLinkService: s.link,
  createDocsLinkService: s.create,
  setDocsPrivateService: s.setPrivate,
  enableBaseApiService: vi.fn(),
  updateBaseApiSettingsService: vi.fn(),
}));
vi.mock('../screens/UserGuide', () => ({ default: () => null }));
vi.mock('../screens/DeveloperGuide', () => ({ default: () => null, Code: () => null }));

const api = (isPrivate?: boolean) => ({
  data: {
    base_id: 'b1',
    enabled: true,
    public_id: 'bs_1',
    base_path: '/api/v1/bs_1',
    settings: { base_management: { enabled: false }, ...(isPrivate === undefined ? {} : { docs: { private: isPrivate } }) },
  },
});
const paths = (sig: string) => ({
  docs: `/api/v1/bs_1/docs?sig=${sig}`,
  redoc: `/api/v1/bs_1/redoc?sig=${sig}`,
  openapi: `/api/v1/bs_1/openapi.json?sig=${sig}`,
  postman: `/api/v1/bs_1/postman.json?sig=${sig}`,
  expires_at: '2027-01-05T10:00:00Z',
});
const status = {
  base_id: 'b1',
  base_title: 'Sales',
  workspace_title: 'Acme',
  state: 'off',
  configured: true,
  api: { base_id: 'b1', enabled: true, public_id: 'bs_1', base_path: '/api/v1/bs_1' },
  app_login: { status: 'on', other_bases_on: 0 },
  grants: { state: 'in_step', tables: 0, pending_tables: [] },
  checklist: [],
  warnings: [],
} as unknown as AppAuthStatus;

const show = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
const swagger = () => screen.getByRole('link', { name: /Swagger UI/ });

beforeEach(() => {
  vi.clearAllMocks();
  s.link.mockResolvedValue({ data: paths('mine') });
});

describe('who can open the API docs', () => {
  it('opens private docs with a signed link', async () => {
    s.get.mockResolvedValue(api(true));
    show(<DocumentationScreen baseId="b1" status={status} />);
    await waitFor(() => expect(swagger()).toHaveAttribute('href', 'https://api.example.com/api/v1/bs_1/docs?sig=mine'));
    expect(screen.getByRole('switch', { name: 'Private docs' })).toBeChecked();
  });

  it('keeps the plain address when the user may not have a link', async () => {
    s.get.mockResolvedValue(api(true));
    s.link.mockRejectedValue(new Error('forbidden'));
    show(<DocumentationScreen baseId="b1" status={status} />);
    await waitFor(() => expect(s.link).toHaveBeenCalled());
    expect(swagger().getAttribute('href')).toMatch(/\/api\/v1\/bs_1\/docs$/);
  });

  it('makes a link for someone else', async () => {
    s.get.mockResolvedValue(api(true));
    s.create.mockResolvedValue({ data: paths('theirs') });
    show(<DocumentationScreen baseId="b1" status={status} />);
    fireEvent.change(await screen.findByLabelText('How long the link works'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));
    expect(await screen.findByText('https://api.example.com/api/v1/bs_1/docs?sig=theirs')).toBeInTheDocument();
    expect(s.create).toHaveBeenCalledWith('b1', 30);
  });

  it('turns private on for a base from before, whose docs are public', async () => {
    s.get.mockResolvedValue(api(false));
    s.setPrivate.mockResolvedValue(api(true));
    show(<DocumentationScreen baseId="b1" status={status} />);
    const toggle = await screen.findByRole('switch', { name: 'Private docs' });
    expect(toggle).not.toBeChecked();
    expect(s.link).not.toHaveBeenCalled();
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Private docs' })).toBeChecked());
    expect(s.setPrivate).toHaveBeenCalledWith('b1', true);
  });

  it('has no switch on a server without the setting', async () => {
    s.get.mockResolvedValue(api());
    show(<DocumentationScreen baseId="b1" status={status} />);
    await waitFor(() => expect(s.get).toHaveBeenCalled());
    expect(screen.queryByRole('switch', { name: 'Private docs' })).toBeNull();
  });
});

describe('Overview: services', () => {
  it('names the services that need attention, and only those', () => {
    s.get.mockResolvedValue(api(false));
    const services = [
      { key: 'login', name: 'App login', state: 'ok' as const },
      { key: 'email', name: 'Email', state: 'not_set' as const, message: 'Email is not set up on this server (EMAIL_URL).' },
    ];
    show(<OverviewScreen baseId="b1" status={{ ...status, services }} />);
    expect(screen.getByText(/EMAIL_URL/)).toBeInTheDocument();
    expect(screen.getAllByRole('note').filter((n) => /App login is/.test(n.textContent ?? ''))).toHaveLength(0);
  });

  it('shows nothing when every service answers', () => {
    s.get.mockResolvedValue(api(false));
    show(<OverviewScreen baseId="b1" status={{ ...status, services: [{ key: 'login', name: 'App login', state: 'ok' }] }} />);
    expect(screen.queryByText('Services that need attention')).toBeNull();
  });
});

describe('SDK', () => {
  it('Overview shows how to connect with the published package and this base’s address', () => {
    s.get.mockResolvedValue(api(false));
    const { container } = show(<OverviewScreen baseId="b1" status={{ ...status, state: 'on', public_key: 'pk_live_mine' } as AppAuthStatus} />);
    expect(container).toHaveTextContent("import { createClient } from '@serenibase/js'");
    expect(container).toHaveTextContent("/api/v1/bs_1'");
    expect(container).toHaveTextContent('.limit(50).list()');
    expect(screen.getByRole('button', { name: 'SDK documentation' })).toBeInTheDocument();
  });

  it('Documentation opens on the SDK, and links to the page to share', async () => {
    s.get.mockResolvedValue(api(false));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/?tab=sdk']}><DocumentationScreen baseId="b1" status={status} /></MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('tab', { name: 'SDK' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('navigation', { name: 'SDK documentation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /SDK docs/ })).toHaveAttribute('href', '/guide/sdk');
  });
});
