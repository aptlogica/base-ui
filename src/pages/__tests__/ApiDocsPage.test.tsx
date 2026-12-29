import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ApiDocsPage from '../ApiDocsPage';
import { useBaseApi } from '../../components/platform/useBaseApi';
import { ENDPOINT_GROUPS, ENDPOINT_SUMMARY } from '../../components/platform/docs/apiDocsContent';

vi.mock('../../components/platform/useBaseApi', () => ({
  useBaseApi: vi.fn(),
  useDocsUrls: (_: unknown, base: string) => ({ isPrivate: false, ready: true, urls: { swagger: `${base}/docs`, redoc: `${base}/redoc`, spec: '', postman: '' } }),
}));
vi.mock('../../service/clientService', () => ({ getApiOrigin: () => 'https://api.example.com' }));

const useBaseApiMock = vi.mocked(useBaseApi);

const mockStatus = (data: unknown) => {
  useBaseApiMock.mockReturnValue({ data, isLoading: false, error: null } as any);
};

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/base/base-1/developer/api-docs']}>
      <Routes>
        <Route path="/base/:baseId/developer/api-docs" element={<ApiDocsPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );

const ENABLED = { base_id: 'base-1', enabled: true, public_id: 'bs_ab12cd34ef', base_path: '/api/v1/bs_ab12cd34ef' };
const BASE = 'https://api.example.com/api/v1/bs_ab12cd34ef';

const menu = () => screen.getByRole('navigation', { name: 'Docs sections' });
const openPage = (label: string) => fireEvent.click(within(menu()).getByRole('button', { name: label }));

// The text of every code panel; highlighting splits lines into spans, so panels are read as a whole
const codePanels = () => Array.from(document.querySelectorAll('pre code')).map((el) => el.textContent ?? '');

describe('ApiDocsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses the base URL in the examples once the API is on', () => {
    mockStatus(ENABLED);
    renderPage();

    expect(useBaseApiMock).toHaveBeenCalledWith('base-1');
    // In the header and on the Introduction page
    expect(screen.getAllByText(BASE).length).toBeGreaterThanOrEqual(1);
    expect(codePanels()).toContain(BASE);
    expect(screen.getByText(/This is your base's address/)).toBeInTheDocument();

    openPage('List tables');
    const curl = codePanels().find((code) => code.startsWith(`curl "${BASE}/tables"`));
    expect(curl).toContain('-H "X-Api-Key: YOUR_API_KEY"');
  });

  it('uses a sample address and says how to turn the API on when it is off', () => {
    mockStatus({ base_id: 'base-1', enabled: false });
    renderPage();

    expect(codePanels()).toContain('https://api.example.com/api/v1/bs_8f3k2m9qx7');
    expect(screen.getByText(/The API is not turned on for this base yet/)).toBeInTheDocument();
  });

  it('explains the live docs and links to the base pages once the API is on', () => {
    mockStatus(ENABLED);
    renderPage();
    openPage('Live docs');

    expect(screen.getByRole('heading', { name: 'Live docs', level: 2 })).toBeInTheDocument();
    expect(screen.getByText(`${BASE}/openapi.json`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Swagger UI/ })).toHaveAttribute('href', `${BASE}/docs`);
    expect(screen.getByRole('link', { name: /Open ReDoc/ })).toHaveAttribute('href', `${BASE}/redoc`);
  });

  it('shows sample live docs addresses without links when the API is off', () => {
    mockStatus({ base_id: 'base-1', enabled: false });
    renderPage();
    openPage('Live docs');

    expect(screen.getByText('https://api.example.com/api/v1/bs_8f3k2m9qx7/docs')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open Swagger UI/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Turn the API on to open your base's live docs/)).toBeInTheDocument();
  });

  it('has a page for every endpoint, and lists them all on the Introduction', () => {
    mockStatus(ENABLED);
    renderPage();

    const summary = screen.getByRole('heading', { name: 'Endpoints' }).parentElement as HTMLElement;
    // A header row and one row per endpoint
    expect(within(summary).getAllByRole('row')).toHaveLength(ENDPOINT_SUMMARY.length + 1);

    for (const endpoint of ENDPOINT_GROUPS.flatMap((g) => g.endpoints)) {
      openPage(endpoint.title);
      expect(screen.getByRole('heading', { name: endpoint.title, level: 2 })).toBeInTheDocument();
      expect(screen.getByText(endpoint.summary)).toBeInTheDocument();
    }
    for (const page of ['Field values', 'Safe retries', 'Errors', 'Limits']) {
      openPage(page);
      expect(screen.getByRole('heading', { name: page, level: 2 })).toBeInTheDocument();
    }
  });

  it('switches the examples between cURL and JavaScript', () => {
    mockStatus(ENABLED);
    renderPage();
    openPage('List tables');

    expect(screen.getByRole('button', { name: 'cURL' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'JavaScript' }));

    expect(screen.getByRole('button', { name: 'JavaScript' })).toHaveAttribute('aria-pressed', 'true');
    expect(codePanels().some((code) => code.startsWith(`const res = await fetch("${BASE}/tables", {`))).toBe(true);
    expect(codePanels().some((code) => code.startsWith('curl'))).toBe(false);

    // The language stays picked on other pages
    openPage('Get a table and its fields');
    expect(screen.getByRole('button', { name: 'JavaScript' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the scenario picked in the examples', () => {
    mockStatus(ENABLED);
    renderPage();
    openPage('List tables');

    const examples = screen.getByRole('group', { name: 'Examples' });
    const wrongBase = within(examples).getByRole('button', { name: /Wrong base ID/ });
    expect(wrongBase).toHaveAttribute('aria-pressed', 'false');
    expect(codePanels().some((code) => code.startsWith('HTTP/1.1 200 OK'))).toBe(true);

    fireEvent.click(wrongBase);

    expect(wrongBase).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Every endpoint answers this way/)).toBeInTheDocument();
    expect(codePanels().some((code) => code.startsWith('HTTP/1.1 404 Not Found'))).toBe(true);
  });

  it('marks the page picked in the menu', () => {
    mockStatus(ENABLED);
    renderPage();

    openPage('Create records');

    expect(within(menu()).getByRole('button', { name: 'Create records' })).toHaveAttribute('aria-current', 'page');
    expect(within(menu()).getByRole('button', { name: 'Introduction' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('heading', { name: 'Create records', level: 2 })).toBeInTheDocument();
  });

  it('filters the menu with the search box', () => {
    mockStatus(ENABLED);
    renderPage();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search the docs' }), { target: { value: 'delete' } });

    expect(within(menu()).getByRole('button', { name: 'Delete records' })).toBeInTheDocument();
    expect(within(menu()).queryByRole('button', { name: 'List tables' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search the docs' }), { target: { value: 'nothing like this' } });
    expect(screen.getByText(/No pages match/)).toBeInTheDocument();
  });

  it('moves to the next and previous page', () => {
    mockStatus(ENABLED);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Next\s*Live docs/ }));
    expect(screen.getByRole('heading', { name: 'Live docs', level: 2 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Previous\s*Introduction/ }));
    expect(screen.getByRole('heading', { name: 'Introduction', level: 2 })).toBeInTheDocument();
  });

  it('goes back to home', () => {
    mockStatus(ENABLED);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));

    expect(screen.getByTestId('where')).toHaveTextContent('/workspace');
  });
});
