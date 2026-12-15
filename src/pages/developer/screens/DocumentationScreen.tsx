// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BookOpen, Download, ExternalLink, FileCode2, FileJson, KeyRound } from 'lucide-react';
import type { AppAuthStatus } from '../../../types/developer';
import { Button, Card, CopyButton, Screen, Tabs } from './ui';
import UserGuide from './UserGuide';

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || window.location.origin;

type Tab = 'user' | 'guide' | 'swagger' | 'redoc';

// The base API serves its own docs, generated from the base's tables and fields (sereni-base
// internal/platform/docs_page.go): /docs is Swagger UI, /redoc is ReDoc, /openapi.json is the spec.
export const docsUrls = (status: AppAuthStatus) => {
  const base = `${API_BASE_URL}${status.api.base_path ?? `/api/v1/${status.api.public_id ?? ''}`}`;
  return { base, swagger: `${base}/docs`, redoc: `${base}/redoc`, spec: `${base}/openapi.json` };
};

// Developer › Documentation: a plain-language user guide, a short guide for developers and the API reference of
// this base (Swagger UI and ReDoc)
const DocumentationScreen: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const [tab, setTab] = useState<Tab>('user');
  const urls = docsUrls(status);
  const navigate = useNavigate();
  const { workspaceId } = useParams();

  return (
    <Screen
      wide
      title="Documentation"
      intro={`How to use the Developer section, and the API reference of ${status.base_title}. The reference changes as soon as a table or field changes.`}
      actions={
        <>
          <Button icon={<FileCode2 className="w-4 h-4" />} onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/reference`)}>
            API reference
          </Button>
          <a href={urls.spec} target="_blank" rel="noreferrer" download={`${status.api.public_id ?? 'base'}-openapi.json`}>
            <Button icon={<Download className="w-4 h-4" />}>OpenAPI spec</Button>
          </a>
        </>
      }
    >
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <LinkTile icon={<BookOpen className="w-4 h-4 text-green-600" />} title="Swagger UI" hint="Try requests from the browser" href={urls.swagger} />
          <LinkTile icon={<BookOpen className="w-4 h-4 text-blue-600" />} title="ReDoc" hint="Read the reference, three-panel" href={urls.redoc} />
          <LinkTile icon={<FileJson className="w-4 h-4 text-amber-600" />} title="openapi.json" hint="OpenAPI 3, for code generators" href={urls.spec} />
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-xl border bg-gray-50 px-3 py-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Base URL</span>
          <code className="flex-1 break-all text-sm text-gray-900">{urls.base}</code>
          <CopyButton text={urls.base} label="Copy base URL" />
        </div>
      </Card>

      <Tabs<Tab>
        tabs={[
          { key: 'user', label: 'User guide' },
          { key: 'guide', label: 'Developer guide' },
          { key: 'swagger', label: 'Swagger UI' },
          { key: 'redoc', label: 'ReDoc' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'user' && (
        <UserGuide appLoginOn={status.state === 'on'} onOpen={(s) => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/${s}`)} />
      )}
      {tab === 'guide' && <Guide base={urls.base} publicKey={status.public_key} onKeys={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/keys`)} />}
      {(tab === 'swagger' || tab === 'redoc') && <Embedded title={tab === 'swagger' ? 'Swagger UI' : 'ReDoc'} src={tab === 'swagger' ? urls.swagger : urls.redoc} />}
    </Screen>
  );
};

const LinkTile: React.FC<{ icon: React.ReactNode; title: string; hint: string; href: string }> = ({ icon, title, hint, href }) => (
  <a href={href} target="_blank" rel="noreferrer" className="group flex items-start gap-3 rounded-xl border p-3 hover:border-green-600 hover:bg-green-50/40 transition-colors">
    <span className="mt-0.5">{icon}</span>
    <span className="flex-1 min-w-0">
      <span className="flex items-center gap-1 text-sm font-medium text-primary">
        {title} <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-green-700" />
      </span>
      <span className="block text-xs text-secondary">{hint}</span>
    </span>
  </a>
);

// The docs pages, framed from the API's origin; "Open in new tab" when the frame is too small
const Embedded: React.FC<{ title: string; src: string }> = ({ title, src }) => (
  <Card className="p-0! overflow-hidden">
    <div className="flex items-center gap-2 border-b px-4 py-2">
      <span className="flex-1 text-sm font-medium text-primary">{title}</span>
      <a href={src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-green-700 hover:underline">
        Open in new tab <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
    <iframe title={title} src={src} className="w-full h-[75vh] border-0 bg-white" />
  </Card>
);

const Code: React.FC<{ children: string }> = ({ children }) => (
  <div className="relative">
    <pre className="overflow-x-auto rounded-xl bg-gray-900 p-4 pr-12 text-[13px] leading-relaxed text-gray-100">
      <code>{children}</code>
    </pre>
    <span className="absolute right-2 top-2 [&_button]:text-gray-300 [&_button:hover]:bg-gray-800">
      <CopyButton text={children} label="Copy" />
    </span>
  </div>
);

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <Card title={title}>
    <div className="flex flex-col gap-3 text-sm text-gray-800">{children}</div>
  </Card>
);

const ERRORS: [string, number, string][] = [
  ['bad_request', 400, 'Malformed JSON or a bad query parameter'],
  ['unauthorized', 401, 'No API key, or one that isn’t valid for this base'],
  ['invalid_token', 401, 'The user’s access token is wrong or expired; refresh it'],
  ['forbidden', 403, 'The key or the user’s roles don’t allow it'],
  ['not_found', 404, 'Base, table, field or record doesn’t exist, or the API is off'],
  ['ambiguous_name', 409, 'A name matches more than one table or field; use its ID'],
  ['conflict', 409, 'Idempotency key reused with another body, or still running'],
  ['payload_too_large', 413, 'More than 100 records in one request'],
  ['validation_failed', 422, 'Wrong type, unknown field, duplicate key, failed check'],
  ['rate_limited', 429, 'More than 600 requests a minute; wait Retry-After seconds'],
  ['internal_error', 500, 'Server error; quote meta.request_id'],
  ['query_timeout', 503, 'A read ran over 10 seconds; narrow it'],
];

const Guide: React.FC<{ base: string; publicKey?: string; onKeys: () => void }> = ({ base, publicKey, onKeys }) => {
  const key = publicKey ?? 'pk_live_…';
  return (
    <div className="flex flex-col gap-6">
      <Section title="1. Keys and sign-in">
        <p>
          Apps use the <b>public key</b> (<code>pk_</code>): what it can do is limited by Roles & rules, as Anonymous or as the signed-in user.
          Servers use a <b>secret key</b> (<code>sk_</code>), which is not limited by rules. Keep secret keys out of apps.
        </p>
        <p>
          Send the key in <code>X-Api-Key</code> with every request. To act as a user of your app, log them in and also send their{' '}
          <code>access_token</code>. The other examples leave the key out to stay short.
        </p>
        <Code>{`curl "${base}/tables" -H "X-Api-Key: ${key}"

# App login: sign up, log in, then send the user's token
curl -X POST "${base}/auth/signup" -H "X-Api-Key: ${key}" \\
  -H "Content-Type: application/json" -d '{"email": "asha@example.com", "password": "…"}'
curl -X POST "${base}/auth/login" -H "X-Api-Key: ${key}" \\
  -H "Content-Type: application/json" -d '{"email": "asha@example.com", "password": "…"}'
curl "${base}/tables/Orders/records" -H "X-Api-Key: ${key}" -H "Authorization: Bearer <access_token>"
curl -X POST "${base}/auth/logout" -H "X-Api-Key: ${key}" \\
  -H "Content-Type: application/json" -d '{"refresh_token": "…"}'`}</Code>
        <div>
          <Button icon={<KeyRound className="w-4 h-4" />} onClick={onKeys}>
            Manage keys
          </Button>
        </div>
        <Code>{`npm install @serenibase/sdk

import { createClient } from '@serenibase/sdk'

const sb = createClient({ url: '${API_BASE_URL}', baseId: '${base.split('/').pop()}', key: '${key}' })
await sb.auth.signIn({ email, password })   // optional: act as an app user`}</Code>
      </Section>

      <Section title="2. Find your tables and fields">
        <p>Tables and fields can be named (exact, case-sensitive, URL-encoded) or given by ID (<code>tbl_…</code>, <code>fld_…</code>). Apps that must survive renames should use IDs.</p>
        <Code>{`curl "${base}/tables"
curl "${base}/tables/Orders"          # fields, types and select options
curl "${base}/tables/Orders/columns"  # database types, defaults, primary key, constraints`}</Code>
      </Section>

      <Section title="3. Read records">
        <Code>{`curl "${base}/tables/Orders/records?limit=20"
curl "${base}/tables/Orders/records/rec_0190f1a2b3c47d4e8f50123456789a42"
curl -g "${base}/tables/Products/records/by-key?key[SKU]=A1&key[Region]=EU"`}</Code>
        <p>
          Pages follow <code>meta.next_cursor</code> while <code>meta.has_more</code> is true. Filters, sort, search, linked records (<code>expand</code>),
          counts and groups are in the reference.
        </p>
        <Code>{`{
  "data": [{ "id": "rec_…", "fields": { "Name": "Asha", "Price": 499 }, "created_at": "…", "updated_at": "…" }],
  "error": null,
  "meta": { "request_id": "req_6f1c…", "next_cursor": "eyJ2Ijoy…", "has_more": true, "limit": 20 }
}`}</Code>
      </Section>

      <Section title="4. Write records">
        <Code>{`# Create one (201); up to 100 at once with {"records": [...]}
curl -X POST "${base}/tables/Orders/records" \\
  -H "Content-Type: application/json" -H "Idempotency-Key: order-1042" \\
  -d '{"fields": {"Name": "Asha", "Price": 499}}'

# Update one: only the fields sent change
curl -X PATCH "${base}/tables/Orders/records/rec_…" -H "Content-Type: application/json" -d '{"fields": {"Price": 549}}'

# Delete one
curl -X DELETE "${base}/tables/Orders/records/rec_…"`}</Code>
        <p>
          Send an <code>Idempotency-Key</code> on POST to retry safely: the same key and body gets the first answer again (<code>Idempotent-Replayed: true</code>) for 24 hours.
        </p>
      </Section>

      <Section title="5. Errors">
        <p>
          Errors carry <code>error.code</code>, a message for people and, when useful, <code>details</code>. Every answer has an <code>X-Request-Id</code> header equal to{' '}
          <code>meta.request_id</code>; find it on Logs & usage.
        </p>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="py-1.5 font-semibold">Code</th>
              <th className="py-1.5 font-semibold">HTTP</th>
              <th className="py-1.5 font-semibold">When</th>
            </tr>
          </thead>
          <tbody>
            {ERRORS.map(([code, http, when]) => (
              <tr key={code} className="border-t">
                <td className="py-1.5 font-mono text-xs">{code}</td>
                <td className="py-1.5 tabular-nums">{http}</td>
                <td className="py-1.5 text-secondary">{when}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-secondary">The full list, with every parameter and schema, is in Swagger UI and ReDoc.</p>
      </Section>
    </div>
  );
};

export default DocumentationScreen;
