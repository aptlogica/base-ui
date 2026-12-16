import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ENDPOINT_GROUPS } from '../../../components/platform/docs/apiDocsContent';
import type { AppAuthStatus } from '../../../types/developer';
import DownloadDocsButton, { docsFileName } from '../DownloadDocsButton';
import { docsMarkdown } from '../docsMarkdown';
import { GUIDE_TOPICS } from '../screens/userGuideContent';

vi.mock('../../../components/common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }) }));

const BASE = 'https://api.test/api/v1/bs_1';
const text = docsMarkdown({ title: 'Sales', baseUrl: BASE });
// Headings and prose, without the code blocks
const prose = text.replace(/^```[\s\S]*?^```$/gm, '');

describe('docsMarkdown', () => {
  it('has every topic, both guides and every endpoint with all its examples', () => {
    for (const t of GUIDE_TOPICS) expect(prose).toContain(`\n### ${t.title}\n`);
    expect(prose).toContain('\n### 1. Keys and sign-in\n');
    const endpoints = ENDPOINT_GROUPS.flatMap((g) => g.endpoints);
    for (const e of endpoints) expect(prose).toContain(`\n\`${e.method} ${e.path}\`\n`);
    const examples = endpoints.reduce((n, e) => n + e.examples.length, 0);
    // Plus three for safe retries and one for limits
    expect(text.match(/^```http$/gm)).toHaveLength(examples + 4);
    expect(text.match(/^const res = await fetch/gm)).toHaveLength(examples + 4);
    for (const page of ['Introduction', 'Field values', 'Column types', 'Errors', 'Limits']) expect(prose).toContain(`\n#### ${page}\n`);
  });

  it('links every entry of the contents to one heading', () => {
    const links = [...prose.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]);
    const anchors = [...prose.matchAll(/<a id="([^"]+)">/g)].map((m) => m[1]);
    expect(links).toEqual(anchors);
    expect(new Set(anchors).size).toBe(anchors.length);
  });

  it('is clean Markdown: closed code blocks, whole tables and nothing from the screen', () => {
    expect((text.match(/^```/gm) ?? []).length % 2).toBe(0);
    for (const table of prose.match(/(?:^\|.*\|$\n?)+/gm) ?? []) {
      const widths = table.trim().split('\n').map((row) => row.replace(/\\\|/g, '').split('|').length);
      expect(new Set(widths).size, table.slice(0, 200)).toBe(1);
    }
    expect(prose).not.toMatch(/undefined|\[object|className|<div|<span|Manage keys|Open Swagger UI/);
    expect(text).toContain(`curl "${BASE}/tables"`);
  });
});

describe('DownloadDocsButton', () => {
  afterEach(() => vi.restoreAllMocks());

  it('saves the file under the name of the base', async () => {
    let saved: Blob | undefined;
    let name = '';
    URL.createObjectURL = vi.fn((b: Blob) => { saved = b; return 'blob:docs'; }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
    const status = { base_title: 'Sales CRM', public_key: 'pk_live_mine', api: { enabled: true, base_path: '/api/v1/bs_1' } } as unknown as AppAuthStatus;
    render(<DownloadDocsButton status={status} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download .md' }));
    await waitFor(() => expect(name).toBe('sales-crm-developer-docs.md'));
    expect(saved?.size).toBeGreaterThan(100_000);
  });

  it('makes a safe file name from any title', () => {
    expect(docsFileName('A/B: "test"')).toBe('a-b-test-developer-docs.md');
    expect(docsFileName('विक्री')).toBe('विक्री-developer-docs.md');
    expect(docsFileName('…')).toBe('developer-docs.md');
  });
});
