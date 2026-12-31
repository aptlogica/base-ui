// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import type { DocEndpoint, DocExample } from './apiDocsContent';
import { statusText, toCurl, toFetch, toResponse } from './apiDocsSnippets';
import { DocCode, DocHeading, DocList, DocTable, DocText, InlineCode } from './DocsLayout';

// Each scenario with its request, in cURL and JavaScript, and its response
export const Examples: React.FC<Readonly<{ examples: DocExample[]; baseUrl: string }>> = ({ examples, baseUrl }) => (
  <>
    {examples.map((e) => (
      <React.Fragment key={`${e.status}-${e.title}`}>
        <DocText>
          <b className="font-semibold">{e.title}</b> ({statusText(e.status)})
        </DocText>
        {e.description && <DocText>{e.description}</DocText>}
        <DocCode>{toCurl(baseUrl, e)}</DocCode>
        <DocCode>{toFetch(baseUrl, e)}</DocCode>
        <DocCode>{toResponse(e)}</DocCode>
      </React.Fragment>
    ))}
  </>
);

export const PARAM_PLACE = { path: 'Path', query: 'Query', body: 'Body', header: 'Header' };

// An endpoint: method and path, what it does, its parameters, notes and scenarios
export const EndpointDoc: React.FC<Readonly<{ endpoint: DocEndpoint; baseUrl: string }>> = ({ endpoint, baseUrl }) => (
  <>
    <DocText>
      <InlineCode>{`${endpoint.method} ${endpoint.path}`}</InlineCode>
    </DocText>
    <DocText>{endpoint.summary}</DocText>
    {endpoint.params && (
      <>
        <DocHeading>Parameters</DocHeading>
        <DocTable head={['Parameter', 'In', 'Description']} rows={endpoint.params.map((p) => [<InlineCode key="n">{p.name}</InlineCode>, PARAM_PLACE[p.in], p.description])} />
      </>
    )}
    {endpoint.notes && (
      <>
        <DocHeading>Good to know</DocHeading>
        <DocList items={endpoint.notes} />
      </>
    )}
    <DocHeading>Examples</DocHeading>
    <Examples examples={endpoint.examples} baseUrl={baseUrl} />
  </>
);
