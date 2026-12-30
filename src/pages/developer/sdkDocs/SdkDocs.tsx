// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useRef } from 'react';
import { ArrowRight, ExternalLink, Info } from 'lucide-react';
import { Code } from '../screens/DeveloperGuide';
import { Button, Card, linkClass, selectClass } from '../screens/ui';
import { PLANNED_LANGUAGES, SDK_LANGUAGES, fillSdkCode, findSdkPage, resolveSdkLink } from './content';
import { parseInline, type Block } from './markdown';
import { SDK_REPOSITORY } from './paths';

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
}

// The documentation of the SDKs: pages on the left, the page, and its headings on the right
const SdkDocs: React.FC<Props> = ({ location, onLocation, base, publicKey }) => {
  const { language, page } = findSdkPage(location.language, location.page);
  const { hash } = location;
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(location);
  const next = language.pages[language.pages.indexOf(page) + 1];
  const headings = page.blocks.filter((b): b is Extract<Block, { type: 'heading' }> => b.type === 'heading' && b.level === 2);

  useEffect(() => {
    const isNew = shown.current !== location;
    shown.current = location;
    const heading = hash ? [...(top.current?.querySelectorAll('[id]') ?? [])].find((el) => el.id === hash) : undefined;
    // Opening the documentation leaves the screen where it is; another page starts at its beginning
    if (heading) heading.scrollIntoView?.({ block: 'start' });
    else if (isNew) top.current?.scrollIntoView?.({ block: 'start' });
    // A new location object each time, so that the same heading can be chosen again
  }, [location, hash]);

  const show = (pageId: string, anchor?: string) => onLocation({ language: language.id, page: pageId, hash: anchor });
  const text = (value: string) => <Text text={value} language={language.id} page={page.id} onPage={show} />;

  return (
    <div ref={top} className="flex flex-col md:flex-row items-start gap-6">
      <nav aria-label="SDK documentation" className="w-full md:w-52 shrink-0 md:sticky md:top-4 flex flex-col gap-3">
        {SDK_LANGUAGES.length > 1 && (
          <select aria-label="Language" className={selectClass} value={language.id} onChange={(e) => onLocation({ language: e.target.value, page: page.id })}>
            {SDK_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        )}
        {language.groups.map((group) => (
          <div key={group.title} className="flex flex-wrap md:flex-col gap-0.5">
            <span className="w-full px-3 pb-1 text-xs font-semibold text-gray-500">{group.title}</span>
            {group.pages.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-current={p === page ? 'page' : undefined}
                onClick={() => show(p.id)}
                className={`px-3 py-2 rounded-xl text-sm text-left transition-colors ${
                  p === page ? 'bg-green-50 font-medium text-green-700' : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>
        ))}
        <p className="px-3 text-xs leading-relaxed text-secondary">
          {language.name}. Planned: {PLANNED_LANGUAGES.join(', ')}.
        </p>
      </nav>

      <div className="flex-1 min-w-0 w-full flex flex-col gap-4">
        <Card>
          <div className="flex flex-col gap-4 text-sm leading-relaxed text-gray-800">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <h2 className="flex-1 min-w-[12rem] text-2xl! font-semibold text-primary">{page.title}</h2>
              <a href={`${SDK_REPOSITORY}/tree/main/${language.source}`} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 ${linkClass}`}>
                SDK on GitHub <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            {page.blocks.map((block, i) => (
              // The page is fixed text, so the position is a stable key
              <BlockView key={`${page.id}-${i}`} block={block} text={text} fill={(code) => fillSdkCode(code, base, publicKey)} />
            ))}
          </div>
        </Card>
        {next && (
          <Button variant="ghost" className="self-end" onClick={() => show(next.id)}>
            Next: {next.title} <ArrowRight className="w-4 h-4" />
          </Button>
        )}
      </div>

      {headings.length > 1 && (
        <nav aria-label="On this page" className="hidden 2xl:flex w-48 shrink-0 sticky top-4 flex-col gap-1">
          <span className="px-2 pb-1 text-xs font-semibold text-gray-500">On this page</span>
          {headings.map((h) => (
            <button key={h.id} type="button" onClick={() => show(page.id, h.id)} className="px-2 py-1 rounded-lg text-xs text-left text-secondary hover:bg-gray-100 hover:text-primary">
              {h.text.replaceAll('`', '')}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
};

// Sizes in px: the app's theme turns text-lg off
const HEADING = ['', 'text-xl!', 'mt-6 text-[17px]!', 'mt-3 text-[15px]!', 'text-sm!'];

const BlockView: React.FC<{ block: Block; text: (value: string) => React.ReactNode; fill: (code: string) => string }> = ({ block, text, fill }) => {
  switch (block.type) {
    case 'heading': {
      const Tag = `h${Math.min(block.level + 1, 6)}` as 'h3';
      return <Tag id={block.id} className={`scroll-mt-4 font-semibold text-primary ${HEADING[block.level]}`}>{text(block.text)}</Tag>;
    }
    case 'code':
      return <Code>{fill(block.text)}</Code>;
    case 'quote':
      return (
        <div role="note" className="flex gap-3 rounded-xl bg-amber-50 px-4 py-3">
          <Info className="w-4 h-4 mt-1 shrink-0 text-amber-600" aria-hidden="true" />
          <p className="min-w-0">{text(block.text)}</p>
        </div>
      );
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul';
      return (
        <List className={`${block.ordered ? 'list-decimal' : 'list-disc'} pl-5 flex flex-col gap-1.5`}>
          {block.items.map((item) => <li key={item}>{text(item)}</li>)}
        </List>
      );
    }
    case 'table':
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500">
                {block.head.map((h, i) => <th key={i} className="py-2 pr-4 font-semibold">{text(h)}</th>)}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, i) => (
                <tr key={i} className="border-t align-top">
                  {row.map((cell, j) => <td key={j} className="py-2 pr-4">{text(cell)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return <p>{text(block.text)}</p>;
  }
};

const Text: React.FC<{ text: string; language: string; page: string; onPage: (page: string, hash?: string) => void }> = ({ text, ...rest }) => (
  <>
    {parseInline(text).map((part, i) => {
      if (part.type === 'code') return <code key={i} className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[0.85em] text-primary">{part.text}</code>;
      if (part.type === 'bold') return <b key={i}><Text text={part.text} {...rest} /></b>;
      if (part.type === 'text') return <React.Fragment key={i}>{part.text}</React.Fragment>;
      const target = resolveSdkLink(part.href, rest.language, rest.page);
      return 'url' in target ? (
        <a key={i} href={target.url} target="_blank" rel="noreferrer" className={linkClass}>{part.text}</a>
      ) : (
        <button key={i} type="button" className={`inline text-left ${linkClass}`} onClick={() => rest.onPage(target.page, target.hash)}>{part.text}</button>
      );
    })}
  </>
);

export default SdkDocs;
