import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import PublicSdkDocsPage from '../../../PublicSdkDocsPage';
import SdkDocs, { type SdkLocation } from '../SdkDocs';
import { SDK_LANGUAGES, resolveSdkLink } from '../content';
import { parseInline, parseMarkdown, type Block } from '../markdown';
import { SDK_DOCS_PATH } from '../paths';

const Docs = ({ start = {}, ...rest }: { start?: SdkLocation; base?: string; publicKey?: string }) => {
  const [location, setLocation] = useState(start);
  return <SdkDocs location={location} onLocation={setLocation} {...rest} />;
};
const pages = SDK_LANGUAGES.flatMap((language) => language.pages.map((page) => ({ language, page })));
const texts = (block: Block): string[] => {
  if (block.type === 'code') return [];
  if (block.type === 'list') return block.items;
  return block.type === 'table' ? [block.head, ...block.rows].flat() : [block.text];
};

describe('the SDK documentation', () => {
  it.each(pages.map(({ language, page }) => [`${language.id}/${page.id}`, page] as const))('%s has a title and only Markdown we can show', (_, page) => {
    expect(page.title).not.toBe(page.id);
    expect(page.blocks.length).toBeGreaterThan(3);
    for (const block of page.blocks) {
      if (block.type === 'table') for (const row of block.rows) expect(row).toHaveLength(block.head.length);
      const plain = texts(block).flatMap(parseInline).filter((p) => p.type === 'text' || p.type === 'bold').flatMap((p) => (p.type === 'bold' ? parseInline(p.text) : [p]));
      for (const part of plain) if (part.type !== 'code') expect(part.text).not.toMatch(/\*\*|`|\]\(|^#|^\s*\|/);
    }
  });

  it('links lead to pages and headings that exist', () => {
    for (const { language, page } of pages) {
      const links = page.blocks.flatMap(texts).flatMap(parseInline).filter((p) => p.type === 'link');
      for (const link of links) {
        const target = resolveSdkLink(link.href, language.id, page.id);
        if ('url' in target) continue;
        const found = language.pages.find((p) => p.id === target.page);
        expect(found, link.href).toBeDefined();
        if (target.hash) expect(found?.blocks.some((b) => b.type === 'heading' && b.id === target.hash), link.href).toBe(true);
      }
    }
  });

  it('opens pages from the menu and from links in the text', () => {
    render(<Docs />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Introduction');
    fireEvent.click(within(screen.getByRole('navigation', { name: 'SDK documentation' })).getByRole('button', { name: 'Files' }));
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Files');
    fireEvent.click(screen.getByRole('button', { name: /^Next:/ }));
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Sign users in');
  });

  it('fills in the address and public key of the base', () => {
    const { container } = render(<Docs start={{ page: 'client' }} base="https://my.test/api/v1/bs_1" publicKey="pk_live_mine" />);
    expect(container).toHaveTextContent("url: 'https://my.test/api/v1/bs_1'");
    expect(container).toHaveTextContent("key: 'pk_live_mine'");
    expect(container).toHaveTextContent("url: 'https://my.test', baseId: 'bs_1', key: 'pk_live_mine'");
    expect(container).not.toHaveTextContent('bs_8f3k2m9qx7');
  });

  it('has a public address for every page, and shows the first page for one that does not exist', async () => {
    const open = (path: string) =>
      render(
        <MemoryRouter initialEntries={[path]}>
          <Routes><Route path={`${SDK_DOCS_PATH}/:language?/:page?`} element={<PublicSdkDocsPage />} /></Routes>
        </MemoryRouter>,
      );
    const { unmount } = open('/guide/sdk/js/errors#classes');
    expect(await screen.findByRole('heading', { level: 2 })).toHaveTextContent('Errors and retries');
    unmount();
    open('/guide/sdk/js/nothing');
    expect(await screen.findByRole('heading', { level: 2 })).toHaveTextContent('Introduction');
  });
});

describe('parseMarkdown', () => {
  it('reads each kind of block', () => {
    const source = '# T\n\none\ntwo\n- a\n- b\n\n1. x\n\n> q\n> r\n\n| A | B |\n|---|---|\n| 1 | `2` |\n\n```ts\n# not a heading\n\n```\n';
    expect(parseMarkdown(source)).toEqual([
      { type: 'heading', level: 1, text: 'T', id: 't' },
      { type: 'paragraph', text: 'one two' },
      { type: 'list', ordered: false, items: ['a', 'b'] },
      { type: 'list', ordered: true, items: ['x'] },
      { type: 'quote', text: 'q r' },
      { type: 'table', head: ['A', 'B'], rows: [['1', '`2`']] },
      { type: 'code', language: 'ts', text: '# not a heading\n' },
    ]);
  });
});
