// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { KeyRound } from 'lucide-react';
import { API_BASE_URL } from '../docsUrls';
import { Button, Card, CopyButton, Note, tableClass } from './ui';

const Code: React.FC<{ children: string }> = ({ children }) => (
  <div className="relative">
    <pre className="overflow-x-auto rounded-xl bg-[#181D27] px-5 py-4 pr-12 text-xs leading-[1.8] text-[#EDEDED]">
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

// Developer › Documentation › Developer guide. Also turned into Markdown for the download (docsMarkdown.tsx)
const DeveloperGuide: React.FC<{ base: string; publicKey?: string; onKeys: () => void }> = ({ base, publicKey, onKeys }) => {
  const key = publicKey ?? 'pk_live_…';
  return (
    <div className="flex flex-col gap-5">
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

      <Section title="5. Manage app users from your server">
        <p>
          Turn on <b>User management API</b> on Overview and use a secret key with <b>Can manage app users</b>. Never call this from an app.
          Sign-up takes no role, so add users who need a particular role here.
        </p>
        <Code>{`# Add a user with a role, or send "invite": true instead of a password
curl -X POST "${base}/users" -H "X-Api-Key: sk_live_…" -H "Content-Type: application/json" \\
  -d '{"email": "asha@example.com", "password": "…", "roles": ["editor"]}'

curl "${base}/users?status=active" -H "X-Api-Key: sk_live_…"

# Set the full list of roles on this base
curl -X PUT "${base}/users/<user id>/roles" -H "X-Api-Key: sk_live_…" \\
  -H "Content-Type: application/json" -d '{"roles": ["viewer"]}'

# Block (or /unblock): works on every base of the workspace
curl -X POST "${base}/users/<user id>/block" -H "X-Api-Key: sk_live_…"`}</Code>
        <Note>
          Roles change on this base only. Blocking a user blocks them on every base of the workspace; to take away access to this base only, set their roles
          to an empty list.
        </Note>
      </Section>

      <Section title="6. Errors">
        <p>
          Errors carry <code>error.code</code>, a message for people and, when useful, <code>details</code>. Every answer has an <code>X-Request-Id</code> header equal to{' '}
          <code>meta.request_id</code>; find it on Logs & usage.
        </p>
        <table className={tableClass}>
          <thead>
            <tr>
              <th>Code</th>
              <th>HTTP</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {ERRORS.map(([code, http, when]) => (
              <tr key={code}>
                <td className="font-mono text-xs">{code}</td>
                <td className="tabular-nums">{http}</td>
                <td className="text-secondary">{when}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-secondary">The full list, with every parameter and schema, is in Swagger UI and ReDoc.</p>
      </Section>
    </div>
  );
};

export default DeveloperGuide;
