// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { ExternalLink } from 'lucide-react';
import { DocCode, DocHeading, DocList, DocNote, DocTable, DocText, DocsLayout, InlineCode } from '../../../components/platform/docs/DocsLayout';
import { linkClass, selectClass } from '../screens/ui';
import { PLANNED_LANGUAGES, SDK_LANGUAGES, fillSdkCode, findSdkPage, resolveSdkLink } from './content';
import { parseInline, type Block } from './markdown';
import { SDK_DOCS_PATH, SDK_REPOSITORY } from './paths';

export interface SdkLocation {
  language?: string;
  page?: string;
  /** Anchor of a heading */
  hash?: string;
}

interface Props {
  location: SdkLocation;
  onLocation: (location: SdkLocation) => void;
  /** Address and public key of the base, for the code samples; left out where there is no base */
  base?: string;
  publicKey?: string;
  /** Both columns scroll when they are taller than this */
  height?: number;
}

// The documentation of the SDKs: pages on the left, and the page
const SdkDocs: React.FC<Props> = ({ location, onLocation, base, publicKey, height = 675 }) => {
  const { language, page } = findSdkPage(location.language, location.page);
  const next = language.pages[language.pages.indexOf(page) + 1];
  const show = (pageId: string, anchor?: string) => onLocation({ language: language.id, page: pageId, hash: anchor });
  const text = (value: string) => <Text text={value} language={language.id} page={page.id} onPage={show} />;

  return (
    <DocsLayout
      label="SDK documentation"
      groups={language.groups.map((g) => ({ title: g.title, items: g.pages.map((p) => ({ id: p.id, label: p.title })) }))}
      current={page.id}
      onOpen={(id) => show(id)}
      title={page.title}
      next={next && { id: next.id, label: next.title }}
      height={height}
      hash={location.hash}
      // A new location object each time, so that the same heading can be chosen again
      visit={location}
      navTop={
        SDK_LANGUAGES.length > 1 && (
          <select aria-label="Language" className={`${selectClass} shrink-0`} value={language.id} onChange={(e) => onLocation({ language: e.target.value, page: page.id })}>
            {SDK_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        )
      }
      footer={
        <p className="text-secondary">
          <a href={`${SDK_REPOSITORY}/tree/main/${language.source}`} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 ${linkClass}`}>
            SDK on GitHub <ExternalLink className="w-3.5 h-3.5" />
          </a>
          . Planned: {PLANNED_LANGUAGES.join(', ')}.
        </p>
      }
    >
      {page.blocks.map((block, i) => (
        // The page is fixed text, so the position is a stable key
        <BlockView key={`${page.id}-${i}`} block={block} text={text} fill={(code) => fillSdkCode(code, base, publicKey)} />
      ))}
    </DocsLayout>
  );
};

const BlockView: React.FC<{ block: Block; text: (value: string) => React.ReactNode; fill: (code: string) => string }> = ({ block, text, fill }) => {
  switch (block.type) {
    case 'heading':
      return (
        <DocHeading as={`h${Math.min(block.level + 1, 6)}` as 'h3'} id={block.id}>
          {text(block.text)}
        </DocHeading>
      );
    case 'code':
      return <DocCode>{fill(block.text)}</DocCode>;
    case 'quote':
      return <DocNote>{text(block.text)}</DocNote>;
    case 'list':
      return <DocList ordered={block.ordered} items={block.items.map(text)} />;
    case 'table':
      return <DocTable head={block.head.map(text)} rows={block.rows.map((row) => row.map(text))} />;
    default:
      return <DocText>{text(block.text)}</DocText>;
  }
};

const docLinkClass = 'font-semibold hover:text-green-700 hover:underline';

const Text: React.FC<{ text: string; language: string; page: string; onPage: (page: string, hash?: string) => void }> = ({ text, ...rest }) => (
  <>
    {parseInline(text).map((part, i) => {
      if (part.type === 'code') return <InlineCode key={i}>{part.text}</InlineCode>;
      if (part.type === 'bold') return <b key={i}><Text text={part.text} {...rest} /></b>;
      if (part.type === 'text') return <React.Fragment key={i}>{part.text}</React.Fragment>;
      const target = resolveSdkLink(part.href, rest.language, rest.page);
      return 'url' in target ? (
        <a key={i} href={target.url} target="_blank" rel="noreferrer" className={docLinkClass}>{part.text}</a>
      ) : (
        <a
          key={i}
          href={`${SDK_DOCS_PATH}/${rest.language}/${target.page}${target.hash ? `#${encodeURIComponent(target.hash)}` : ''}`}
          className={docLinkClass}
          onClick={(e) => {
            // With a key held down the browser opens the page's own address, e.g. in a new tab
            if (e.ctrlKey || e.metaKey || e.shiftKey) return;
            e.preventDefault();
            rest.onPage(target.page, target.hash);
          }}
        >
          {part.text}
        </a>
      );
    })}
  </>
);

export default SdkDocs;
