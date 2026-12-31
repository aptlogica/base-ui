// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { DocCode, DocHeading, DocNote, DocTable, DocText, DocsLayout, InlineCode } from '../../../components/platform/docs/DocsLayout';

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
  ['rate_limited', 429, 'Over the limit per minute of this visitor, user or key; wait Retry-After seconds'],
  ['internal_error', 500, 'Server error; quote meta.request_id'],
  ['query_timeout', 503, 'A read ran over 10 seconds; narrow it'],
];

// Also turned into Markdown for the download (docsMarkdown.tsx)
export const DeveloperGuidePage: React.FC<{ base: string; publicKey?: string }> = ({ base, publicKey }) => {
  const key = publicKey ?? 'pk_live_…';
  return (
    <>
      <DocHeading>1. Keys and sign-in</DocHeading>
      <DocText>
        Apps use the <b>public key</b> (<InlineCode>pk_</InlineCode>): what it can do is limited by Roles & rules, as Anonymous or as the signed-in user.
        Servers use a <b>secret key</b> (<InlineCode>sk_</InlineCode>), which is not limited by rules. Keep secret keys out of apps.
      </DocText>
      <DocText>
        Send the key in <InlineCode>X-Api-Key</InlineCode> with every request. To act as a user of your app, log them in and also send their{' '}
        <InlineCode>access_token</InlineCode>. The other examples leave the key out to stay short.
      </DocText>
      <DocCode>{`curl "${base}/tables" -H "X-Api-Key: ${key}"

# App login: sign up, log in, then send the user's token
curl -X POST "${base}/auth/signup" -H "X-Api-Key: ${key}" \\
  -H "Content-Type: application/json" -d '{"email": "asha@example.com", "password": "…"}'
curl -X POST "${base}/auth/login" -H "X-Api-Key: ${key}" \\
  -H "Content-Type: application/json" -d '{"email": "asha@example.com", "password": "…"}'
curl "${base}/tables/Orders/records" -H "X-Api-Key: ${key}" -H "Authorization: Bearer <access_token>"
curl -X POST "${base}/auth/logout" -H "X-Api-Key: ${key}" \\
  -H "Content-Type: application/json" -d '{"refresh_token": "…"}'`}</DocCode>
      <DocText>
        For JavaScript and TypeScript, use the SDK: see <b>SDK</b> on the Documentation screen. Ready-made helper files for a website, React, Node.js and Python are in the User guide, under <b>Connect a frontend</b> and <b>Connect a backend</b>.
      </DocText>

      <DocHeading>2. Find your tables and fields</DocHeading>
      <DocText>Tables and fields can be named (exact, case-sensitive, URL-encoded) or given by ID (<InlineCode>tbl_…</InlineCode>, <InlineCode>fld_…</InlineCode>). Apps that must survive renames should use IDs.</DocText>
      <DocCode>{`curl "${base}/tables"
curl "${base}/tables/Orders"          # fields, types and select options
curl "${base}/tables/Orders/columns"  # database types, defaults, primary key, constraints`}</DocCode>

      <DocHeading>3. Read records</DocHeading>
      <DocCode>{`curl "${base}/tables/Orders/records?limit=20"
curl "${base}/tables/Orders/records/rec_0190f1a2b3c47d4e8f50123456789a42"
curl -g "${base}/tables/Products/records/by-key?key[SKU]=A1&key[Region]=EU"`}</DocCode>
      <DocText>
        Pages follow <InlineCode>meta.next_cursor</InlineCode> while <InlineCode>meta.has_more</InlineCode> is true. Filters, sort, search, linked records (<InlineCode>expand</InlineCode>),
        counts and groups are in the reference.
      </DocText>
      <DocCode>{`{
  "data": [{ "id": "rec_…", "fields": { "Name": "Asha", "Price": 499 }, "created_at": "…", "updated_at": "…" }],
  "error": null,
  "meta": { "request_id": "req_6f1c…", "next_cursor": "eyJ2Ijoy…", "has_more": true, "limit": 20 }
}`}</DocCode>

      <DocHeading>4. Write records</DocHeading>
      <DocCode>{`# Create one (201); up to 100 at once with {"records": [...]}
curl -X POST "${base}/tables/Orders/records" \\
  -H "Content-Type: application/json" -H "Idempotency-Key: order-1042" \\
  -d '{"fields": {"Name": "Asha", "Price": 499}}'

# Update one: only the fields sent change
curl -X PATCH "${base}/tables/Orders/records/rec_…" -H "Content-Type: application/json" -d '{"fields": {"Price": 549}}'

# Delete one
curl -X DELETE "${base}/tables/Orders/records/rec_…"`}</DocCode>
      <DocText>
        Send an <InlineCode>Idempotency-Key</InlineCode> on POST to retry safely: the same key and body gets the first answer again (<InlineCode>Idempotent-Replayed: true</InlineCode>) for 24 hours.
      </DocText>

      <DocHeading>5. Manage app users from your server</DocHeading>
      <DocText>
        Turn on <b>User management API</b> on Overview and use a secret key with <b>Can manage app users</b>. Never call this from an app.
        Sign-up takes no role, so add users who need a particular role here.
      </DocText>
      <DocCode>{`# Add a user with a role, or send "invite": true instead of a password
curl -X POST "${base}/users" -H "X-Api-Key: sk_live_…" -H "Content-Type: application/json" \\
  -d '{"email": "asha@example.com", "password": "…", "roles": ["editor"]}'

curl "${base}/users?status=active" -H "X-Api-Key: sk_live_…"

# Set the full list of roles on this base
curl -X PUT "${base}/users/<user id>/roles" -H "X-Api-Key: sk_live_…" \\
  -H "Content-Type: application/json" -d '{"roles": ["viewer"]}'

# Block (or /unblock): works on every base of the workspace
curl -X POST "${base}/users/<user id>/block" -H "X-Api-Key: sk_live_…"`}</DocCode>
      <DocNote>
        Roles change on this base only. Blocking a user blocks them on every base of the workspace; to take away access to this base only, set their roles
        to an empty list.
      </DocNote>

      <DocHeading>6. Errors</DocHeading>
      <DocText>
        Errors carry <InlineCode>error.code</InlineCode>, a message for people and, when useful, <InlineCode>details</InlineCode>. Every answer has an <InlineCode>X-Request-Id</InlineCode> header equal to{' '}
        <InlineCode>meta.request_id</InlineCode>; find it on Logs & usage.
      </DocText>
      <DocTable head={['Code', 'HTTP', 'When']} rows={ERRORS} />
      <DocText>The full list, with every parameter and schema, is in Swagger UI and ReDoc.</DocText>
    </>
  );
};

// Developer › Documentation › Developer guide
const DeveloperGuide: React.FC<{ base: string; publicKey?: string }> = (props) => (
  <DocsLayout label="Developer guide" groups={GROUPS} current="guide" onOpen={() => {}} title="Developer guide" height={675}>
    <DeveloperGuidePage {...props} />
  </DocsLayout>
);
const GROUPS = [{ items: [{ id: 'guide', label: 'Developer guide' }] }];

export default DeveloperGuide;
