// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Search } from 'lucide-react';
import { getApiOrigin } from '../../../service/clientService';
import { useBaseApi, useDocsUrls } from '../useBaseApi';
import ApiDocsGuidePage, { GETTING_STARTED, GUIDE_PAGE_EXAMPLES, REFERENCE } from './ApiDocsGuidePage';
import { ENDPOINT_GROUPS, SAMPLE_BASE_PATH, type DocEndpoint, type HttpMethod } from './apiDocsContent';
import { CopyButton, EndpointDoc, ExamplesPanel, MethodBadge, endpointSections, sectionDomId } from './ApiDocsBlocks';
import type { SnippetLanguage } from './apiDocsSnippets';

interface NavItem {
  id: string;
  label: string;
  group: string;
  method?: HttpMethod;
  endpoint?: DocEndpoint;
}

// Left menu: guide pages, then one page per endpoint, then reference pages
const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'Getting started',
    items: GETTING_STARTED.map((item) => ({ ...item, group: 'Getting started' })),
  },
  ...ENDPOINT_GROUPS.map((group) => ({
    title: group.title,
    items: group.endpoints.map((e) => ({ id: e.id, label: e.title, group: group.title, method: e.method, endpoint: e })),
  })),
  {
    title: 'Reference',
    items: REFERENCE.map((item) => ({ ...item, group: 'Reference' })),
  },
];

const PAGES = NAV.flatMap((group) => group.items);

interface ApiDocsViewProps {
  baseId?: string | null;
  // Shows a back button; without it there is none (the Developer popup has its own menu)
  onBack?: () => void;
  // Accessible name of the back button, e.g. "Back to base"
  backLabel?: string;
  // Inside the Developer popup, which already has its own heading: the title is not a page heading
  embedded?: boolean;
  // Shown at the end of the header, e.g. a download button
  actions?: React.ReactNode;
}

// How to use the base API: one page per guide section and per endpoint, with request and response
// examples. Shown on its own page (ApiDocsPage) and as Developer › API reference.
const ApiDocsView: React.FC<Readonly<ApiDocsViewProps>> = ({ baseId, onBack, backLabel, embedded = false, actions }) => {
  const { data: status } = useBaseApi(baseId);
  const [language, setLanguage] = useState<SnippetLanguage>('curl');
  const [pageId, setPageId] = useState(PAGES[0].id);
  const [query, setQuery] = useState('');
  const [sectionId, setSectionId] = useState('endpoint');
  const contentRef = useRef<HTMLDivElement>(null);

  // The examples use the base's own address once its API is on, and a sample one until then
  const enabled = Boolean(status?.enabled && status.base_path);
  const baseUrl = `${getApiOrigin()}${enabled ? status?.base_path : SAMPLE_BASE_PATH}`;
  const { urls: docsUrls } = useDocsUrls(baseId, baseUrl);

  const pageIndex = Math.max(0, PAGES.findIndex((p) => p.id === pageId));
  const page = PAGES[pageIndex];
  const previous = PAGES[pageIndex - 1];
  const next = PAGES[pageIndex + 1];
  const sections = page.endpoint ? endpointSections(page.endpoint) : [];

  // The menu, limited to pages whose name or group has the search text
  const menu = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV;
    return NAV.map((group) => ({
      ...group,
      items: group.items.filter((item) => `${item.label} ${item.method ?? ''} ${group.title}`.toLowerCase().includes(q)),
    })).filter((group) => group.items.length > 0);
  }, [query]);

  const openPage = (id: string) => {
    setPageId(id);
    setSectionId('endpoint');
    contentRef.current?.scrollTo?.({ top: 0 });
  };

  const goToSection = (id: string) => {
    document.getElementById(sectionDomId(id))?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    setSectionId(id);
  };

  // On this page: highlights the last section whose heading has scrolled to the top of the content
  const handleScroll = () => {
    if (sections.length === 0) return;
    const top = contentRef.current?.getBoundingClientRect().top ?? 0;
    let current = sections[0].id;
    for (const s of sections) {
      const el = document.getElementById(sectionDomId(s.id));
      if (el && el.getBoundingClientRect().top - top <= 120) current = s.id;
    }
    setSectionId(current);
  };

  const Title = embedded ? 'div' : 'h1';

  return (
    <div className="api-docs flex flex-col h-full min-h-0 min-w-0 bg-card">
      {/* Header */}
      <div className={`flex flex-wrap items-center gap-3 border-b border-(--color-border-primary) shrink-0 ${embedded ? 'px-6 py-4' : 'p-4'}`}>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-xl border border-(--color-border-primary) hover:bg-gray-100 flex items-center justify-center transition-colors shrink-0"
            aria-label={backLabel}
          >
            <ArrowLeft className="text-(--text-color-tertiary) h-[18px] w-[18px]" />
          </button>
        )}
        {!embedded && (
          <div className="w-10 h-10 bg-(--color-bg-brand-primary) rounded-full flex items-center justify-center shrink-0">
            <BookOpen className="text-green-600 h-5 w-5" />
          </div>
        )}
        <div className="min-w-0 flex-1 basis-56">
          <Title className={`${embedded ? 'text-[15px]' : 'text-xl'} font-semibold text-primary truncate`}>Base API docs</Title>
          <p className="text-[13px] text-secondary truncate">Read and write this base's records from your own apps over HTTP</p>
        </div>
        <div className="flex items-center gap-2 h-9 max-w-full min-w-0 pl-3 pr-1 rounded-xl border border-(--color-border-primary) bg-gray-50">
          <span className="text-xs font-medium text-secondary whitespace-nowrap">Base URL</span>
          <code className="min-w-0 truncate font-mono text-[12.5px] text-primary">{baseUrl}</code>
          <CopyButton text={baseUrl} label="Copy base URL" />
        </div>
        {actions}
      </div>

      <div className="flex-1 min-h-0 flex">
        {/* Left menu: search, then each page; endpoints show their method */}
        <nav className="hidden md:flex flex-col w-[260px] shrink-0 border-r border-(--color-border-primary) bg-gray-50" aria-label="Docs sections">
          <div className="p-3 pb-2">
            <label className="flex items-center gap-2 h-9 px-2.5 rounded-xl border border-(--color-border-primary) bg-(--color-card) text-secondary focus-within:border-gray-400">
              <Search className="w-4 h-4 flex-none" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search the docs"
                aria-label="Search the docs"
                className="flex-1 min-w-0 bg-transparent text-[13px] text-primary outline-hidden placeholder:text-(--color-text-placeholder)"
              />
            </label>
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-4">
            {menu.length === 0 && <p className="px-2.5 py-2 text-[13px] text-secondary">No pages match "{query.trim()}".</p>}
            {menu.map((group) => (
              <div key={group.title} className="mb-4">
                <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">{group.title}</div>
                {group.items.map((item) => {
                  const isActive = pageId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openPage(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative w-full min-h-[34px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13.5px] text-left transition-colors duration-200 ${
                        isActive ? 'bg-card shadow-xs font-semibold text-primary' : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      {isActive && <span className="absolute left-0 top-[7px] bottom-[7px] w-[3px] rounded-full api-docs-accent-bg" />}
                      {item.method && (
                        <span aria-hidden="true">
                          <MethodBadge method={item.method} size="sm" />
                        </span>
                      )}
                      <span className="min-w-0 truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>

        {/* The page, with On this page beside it on wide screens */}
        <div ref={contentRef} onScroll={handleScroll} className="flex-1 min-w-0 overflow-y-auto">
          <div className="flex gap-10 px-6 md:px-10 pt-9 pb-14">
            <article className="flex-1 min-w-0 max-w-[780px] space-y-7">
              <header className="space-y-2">
                <div className="text-[13px] font-medium api-docs-accent">{page.group}</div>
                <h2 className="text-[28px] leading-9 font-semibold tracking-tight text-primary">{page.label}</h2>
              </header>

              {page.endpoint ? (
                <EndpointDoc endpoint={page.endpoint} baseUrl={baseUrl} language={language} onLanguage={setLanguage} />
              ) : (
                <div className="space-y-6">
                  <ApiDocsGuidePage id={page.id} baseUrl={baseUrl} enabled={enabled} docsUrls={docsUrls} />
                  {GUIDE_PAGE_EXAMPLES[page.id] && (
                    <ExamplesPanel key={page.id} examples={GUIDE_PAGE_EXAMPLES[page.id]} baseUrl={baseUrl} language={language} onLanguage={setLanguage} />
                  )}
                </div>
              )}

              {/* Previous and next page */}
              <div className="flex flex-wrap gap-3 pt-6 border-t border-(--color-border-primary)">
                {previous ? (
                  <button
                    type="button"
                    onClick={() => openPage(previous.id)}
                    className="flex-1 basis-52 flex flex-col items-start gap-0.5 px-4 py-3 rounded-xl border border-(--color-border-primary) hover:bg-gray-50 text-left transition-colors"
                  >
                    <span className="flex items-center gap-1 text-xs text-secondary">
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      Previous
                    </span>
                    <span className="text-sm font-medium text-primary">{previous.label}</span>
                  </button>
                ) : (
                  <span className="flex-1 basis-52" />
                )}
                {next ? (
                  <button
                    type="button"
                    onClick={() => openPage(next.id)}
                    className="flex-1 basis-52 flex flex-col items-end gap-0.5 px-4 py-3 rounded-xl border border-(--color-border-primary) hover:bg-gray-50 text-right transition-colors"
                  >
                    <span className="flex items-center gap-1 text-xs text-secondary">
                      Next
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-medium text-primary">{next.label}</span>
                  </button>
                ) : (
                  <span className="flex-1 basis-52" />
                )}
              </div>
            </article>

            {sections.length > 0 && (
              <aside aria-label="On this page" className="hidden xl:block w-[190px] shrink-0">
                <div className="sticky top-0 space-y-0.5">
                  <div className="pb-2 pl-3.5 text-xs font-semibold text-primary">On this page</div>
                  {sections.map((s) => {
                    const on = s.id === sectionId;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => goToSection(s.id)}
                        aria-current={on ? 'location' : undefined}
                        className={`block w-full border-l-2 py-1.5 pl-3 text-left text-[13px] transition-colors ${
                          on ? 'api-docs-accent-border font-medium text-primary' : 'border-(--color-border-primary) text-secondary hover:text-primary'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </aside>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ApiDocsView;
