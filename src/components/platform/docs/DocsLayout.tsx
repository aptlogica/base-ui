// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import { CopyButton, Note, focusClass } from '../../../pages/developer/screens/ui';
import type { HttpMethod } from './apiDocsContent';

// The look of every documentation page: pages on the left, the chosen one on the right, and the blocks it is made of.
// docsMarkdown.tsx also turns pages made of these blocks into Markdown.

export interface DocsNavItem {
  id: string;
  label: string;
  method?: HttpMethod;
}
export interface DocsNavGroup {
  title?: string;
  items: DocsNavItem[];
}

const METHOD_CLASS: Record<HttpMethod, string> = {
  GET: 'text-blue-700 theme-dark:text-[#84CAFF]',
  POST: 'text-green-700 theme-dark:text-[#47CD89]',
  PUT: 'text-warning-800 theme-dark:text-[#FDB022]',
  PATCH: 'text-warning-800 theme-dark:text-[#FDB022]',
  DELETE: 'text-red-700 theme-dark:text-[#F97066]',
  QUERY: 'text-[#5925DC] theme-dark:text-[#BDB4FE]',
};

interface DocsLayoutProps {
  /** Accessible name of the list of pages */
  label: string;
  groups: DocsNavGroup[];
  current: string;
  onOpen: (id: string) => void;
  title: string;
  /** Above the list of pages, e.g. a search field */
  navTop?: React.ReactNode;
  next?: DocsNavItem;
  /** Beside the button to the next page */
  footer?: React.ReactNode;
  /** Both columns scroll when they are taller than this */
  height: number;
  /** Id of a heading to start at; a new `visit` goes there again */
  hash?: string;
  visit?: unknown;
  children: React.ReactNode;
}

export const DocsLayout: React.FC<DocsLayoutProps> = ({ label, groups, current, onOpen, title, navTop, next, footer, height, hash, visit, children }) => {
  const nav = useRef<HTMLElement>(null);
  const page = useRef<HTMLElement>(null);
  const opened = useRef(false);

  // A page starts at its beginning, or at the heading asked for
  useEffect(() => {
    const box = page.current;
    if (!box) return;
    const heading = hash ? [...box.querySelectorAll('[id]')].find((el) => el.id === hash) : undefined;
    if (heading) {
      heading.scrollIntoView?.({ block: 'start' });
    } else {
      box.scrollTop = 0;
      // On a narrow screen the page is below the list, and may be out of view
      if (opened.current && nav.current && box.offsetTop > nav.current.offsetTop) box.scrollIntoView?.({ block: 'start' });
    }
    opened.current = true;
  }, [current, hash, visit]);

  return (
    <div className="flex flex-wrap items-start gap-6 text-sm text-primary">
      <nav ref={nav} aria-label={label} style={{ maxHeight: height }} className="flex-[1_1_165px] overflow-y-auto flex flex-col gap-3">
        {navTop}
        {groups.map((group, i) => (
          <div key={group.title ?? i} className="flex flex-col gap-0.5">
            {group.title && <span className="px-3 py-1 font-semibold text-gray-600">{group.title}</span>}
            {group.items.map((item) => {
              const on = item.id === current;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={on ? 'page' : undefined}
                  onClick={() => onOpen(item.id)}
                  className={`flex items-center gap-2 rounded-[7.5px] px-3 py-2 text-left transition-colors ${focusClass} -outline-offset-2! ${
                    on ? 'bg-green-50 font-semibold text-green-700 theme-dark:bg-brand-600/8 theme-dark:text-[#47CD89]' : 'text-secondary hover:bg-gray-50'
                  }`}
                >
                  {item.method && (
                    <code aria-hidden="true" className={`w-[37.5px] shrink-0 font-mono text-xs font-bold ${METHOD_CLASS[item.method]}`}>
                      {item.method}
                    </code>
                  )}
                  <span className="min-w-0">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <section ref={page} aria-label={title} style={{ maxHeight: height }} className="flex-[4_1_390px] min-w-0 overflow-y-auto flex flex-col gap-3.5 rounded-xl border px-7 py-6 [&_b]:font-semibold">
        <h2 className="text-2xl! [font-optical-sizing:none] font-semibold text-primary">{title}</h2>
        {children}
        {(next || footer) && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <div className="flex-1 min-w-0">{footer}</div>
            {next && (
              <button type="button" onClick={() => onOpen(next.id)} className={`flex items-center gap-2 min-h-10 px-2 rounded-lg font-medium text-green-700 hover:text-green-800 ${focusClass}`}>
                Next: {next.label} <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

/** A page outside the app's own layout: a bar with the logo and a title, and what it holds */
export const DocsPage: React.FC<{ title: string; action?: React.ReactNode; children: React.ReactNode }> = ({ title, action, children }) => (
  <div className="h-screen overflow-y-auto bg-card text-sm text-primary">
    <header className="flex flex-wrap items-center gap-3 border-b px-8 py-4">
      <img src="/assets/logo.svg" alt="" className="w-10 h-10 rounded-xl border" />
      <h1 className="flex-1 text-[14px]! font-semibold text-primary">{title}</h1>
      {action}
    </header>
    {children}
  </div>
);
export const docsPageMain = 'max-w-[966px] mx-auto px-6 py-8';

// ---- Blocks ----

export const DocHeading: React.FC<{ as?: 'h3' | 'h4' | 'h5' | 'h6'; id?: string; children: React.ReactNode }> = ({ as: Tag = 'h3', id, children }) => (
  <Tag id={id} className="mt-2.5 scroll-mt-4 text-sm! font-semibold text-primary">
    {children}
  </Tag>
);

export const DocText: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-gray-800">{children}</p>;

/** Pale in both themes, and so is the code in it */
export const DocNote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Note icon={null}>
    <span className="[&_code]:bg-[#F5F5F5]!">{children}</span>
  </Note>
);

export const InlineCode: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <code className="rounded-[4px] bg-gray-100 px-[4px] py-px font-mono text-xs wrap-anywhere">{children}</code>
);

export const DocList: React.FC<{ ordered?: boolean; items: React.ReactNode[] }> = ({ ordered, items }) => {
  const List = ordered ? 'ol' : 'ul';
  return (
    <List className="flex flex-col gap-[5px] pl-1">
      {items.map((item, i) => (
        // The pages are fixed text, so the position is a stable key
        <li key={i} className="flex gap-2.5 text-gray-800">
          <span aria-hidden="true" className="w-5 shrink-0 text-right text-gray-600">
            {ordered ? `${i + 1}.` : '•'}
          </span>
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </List>
  );
};

/** Equal columns, and a last one of twice their width. The roles are written out, because a grid takes them from a table */
export const DocTable: React.FC<{ head: React.ReactNode[]; rows: React.ReactNode[][] }> = ({ head, rows }) => {
  const row = 'grid gap-4';
  const style = { gridTemplateColumns: `${'minmax(0,1fr) '.repeat(head.length - 1)}minmax(0,2fr)` };
  return (
    <div className="shrink-0 overflow-x-auto">
      <table role="table" className="block min-w-[315px] text-sm text-left">
        <thead role="rowgroup" className="block">
          <tr role="row" className={`${row} py-2`} style={style}>
            {head.map((cell, i) => (
              <th key={i} role="columnheader" className="min-w-0 font-semibold text-gray-600">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="block">
          {rows.map((cells, i) => (
            <tr key={i} role="row" className={`${row} border-t py-[7px]`} style={style}>
              {cells.map((cell, j) => (
                <td key={j} role="cell" className="min-w-0 wrap-anywhere">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** Code on a dark ground; its copy button shows with the mouse or the keyboard on it */
export const DocCode: React.FC<{ children: string }> = ({ children }) => (
  <div className="group relative shrink-0">
    <pre className="max-h-[315px] overflow-auto rounded-xl bg-[#181D27] px-5 py-4 font-mono text-xs text-[#EDEDED]">
      <code>{children}</code>
    </pre>
    <span className="absolute right-3 top-2.5 rounded-lg bg-[#181D27] opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
      <CopyButton text={children} label="Copy" className="text-gray-300! hover:bg-white/10!" />
    </span>
  </div>
);
