// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo, useState } from 'react';
import { getApiOrigin } from '../../../service/clientService';
import { CopyButton, Screen, inputClass } from '../../../pages/developer/screens/ui';
import { useBaseApi, useDocsUrls } from '../useBaseApi';
import ApiDocsGuidePage, { GETTING_STARTED, GUIDE_PAGE_EXAMPLES, REFERENCE } from './ApiDocsGuidePage';
import { ENDPOINT_GROUPS, SAMPLE_BASE_PATH, type DocEndpoint } from './apiDocsContent';
import { EndpointDoc, Examples } from './ApiDocsBlocks';
import { DocsLayout, type DocsNavItem } from './DocsLayout';

// Left menu: guide pages, then one page per endpoint, then reference pages
const NAV: { title: string; items: (DocsNavItem & { endpoint?: DocEndpoint })[] }[] = [
  { title: 'Getting started', items: GETTING_STARTED },
  ...ENDPOINT_GROUPS.map((group) => ({
    title: group.title,
    items: group.endpoints.map((e) => ({ id: e.id, label: e.title, method: e.method, endpoint: e })),
  })),
  { title: 'Reference', items: REFERENCE },
];

const PAGES = NAV.flatMap((group) => group.items);

/** The address of a base, to copy */
export const BaseUrlBar: React.FC<Readonly<{ url: string }>> = ({ url }) => (
  <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-gray-50 py-2 pr-2 pl-4 text-sm">
    <span className="font-semibold text-gray-600">BASE URL</span>
    <span className="flex-1 min-w-0">
      <code className="font-mono text-xs wrap-anywhere text-primary">{url}</code>
    </span>
    <CopyButton text={url} label="Copy base URL" />
  </div>
);

interface ApiDocsViewProps {
  baseId?: string | null;
  // Shown at the end of the header, e.g. a download button
  actions?: React.ReactNode;
}

// How to use the base API: one page per guide section and per endpoint, with request and response
// examples. Shown on its own page (ApiDocsPage) and as Developer › API reference.
const ApiDocsView: React.FC<Readonly<ApiDocsViewProps>> = ({ baseId, actions }) => {
  const { data: status } = useBaseApi(baseId);
  const [pageId, setPageId] = useState(PAGES[0].id);
  const [query, setQuery] = useState('');

  // The examples use the base's own address once its API is on, and a sample one until then
  const enabled = Boolean(status?.enabled && status.base_path);
  const baseUrl = `${getApiOrigin()}${enabled ? status?.base_path : SAMPLE_BASE_PATH}`;
  const { urls: docsUrls } = useDocsUrls(baseId, baseUrl);

  const pageIndex = Math.max(0, PAGES.findIndex((p) => p.id === pageId));
  const page = PAGES[pageIndex];
  const examples = GUIDE_PAGE_EXAMPLES[page.id];

  // The menu, limited to pages whose name, method or group has the search text
  const menu = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV;
    return NAV.map((group) => ({
      ...group,
      items: group.items.filter((item) => `${item.label} ${item.method ?? ''} ${group.title}`.toLowerCase().includes(q)),
    })).filter((group) => group.items.length > 0);
  }, [query]);

  return (
    <Screen title="API reference" intro="Read and write this base’s records from your own apps over HTTP." actions={actions}>
      <BaseUrlBar url={baseUrl} />
      <DocsLayout
        label="Docs sections"
        groups={menu}
        current={page.id}
        onOpen={setPageId}
        title={page.label}
        next={PAGES[pageIndex + 1]}
        height={750}
        navTop={
          <>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the docs"
              aria-label="Search the docs"
              className={`${inputClass} shrink-0 rounded-xl! -outline-offset-2!`}
            />
            {menu.length === 0 && <p className="px-3 text-secondary">No pages match "{query.trim()}".</p>}
          </>
        }
      >
        {page.endpoint ? (
          <EndpointDoc endpoint={page.endpoint} baseUrl={baseUrl} />
        ) : (
          <>
            <ApiDocsGuidePage id={page.id} baseUrl={baseUrl} enabled={enabled} docsUrls={docsUrls} />
            {examples && <Examples examples={examples} baseUrl={baseUrl} />}
          </>
        )}
      </DocsLayout>
    </Screen>
  );
};

export default ApiDocsView;
