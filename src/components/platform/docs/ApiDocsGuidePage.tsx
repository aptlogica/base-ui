// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import LiveDocsLinks from '../LiveDocsLinks';
import { liveDocsUrls } from '../liveDocsUrls';
import {
  ENDPOINT_SUMMARY,
  ERROR_CODES,
  FIELD_VALUES,
  ID_PREFIXES,
  IDEMPOTENCY_EXAMPLES,
  RATE_LIMIT_EXAMPLE,
  READ_ONLY_VALUES,
  RESPONSE_EXAMPLES,
  type DocExample,
} from './apiDocsContent';
import { Bullet, Bullets, CodePanel, DocTable, InlineCode, MethodBadge, PanelTitle, WarningNote } from './ApiDocsBlocks';
import { COLUMN_TYPES, COLUMN_TYPES_NOT_ALLOWED } from './apiDocsManagement';

// The pages of API reference that are not about one endpoint. They are also turned into Markdown for the
// download (pages/developer/docsMarkdown.tsx): mark what makes no sense in a file with data-no-export.

export const GETTING_STARTED = [
  { id: 'introduction', label: 'Introduction' },
  { id: 'live-docs', label: 'Live docs' },
  { id: 'responses', label: 'Responses' },
  { id: 'ids-and-names', label: 'IDs and names' },
];

export const REFERENCE = [
  { id: 'field-values', label: 'Field values' },
  { id: 'column-types', label: 'Column types' },
  { id: 'safe-retries', label: 'Safe retries' },
  { id: 'errors', label: 'Errors' },
  { id: 'limits', label: 'Limits' },
];

// Examples shown under a page
export const GUIDE_PAGE_EXAMPLES: Record<string, DocExample[]> = {
  'safe-retries': IDEMPOTENCY_EXAMPLES,
  limits: [RATE_LIMIT_EXAMPLE],
};

const SubHeading: React.FC<Readonly<{ children: React.ReactNode }>> = ({ children }) => (
  <h3 className="text-lg font-semibold text-primary">{children}</h3>
);

const Text: React.FC<Readonly<{ children: React.ReactNode }>> = ({ children }) => (
  <p className="text-[15px] leading-relaxed text-secondary">{children}</p>
);

interface ApiDocsGuidePageProps {
  id: string;
  baseUrl: string;
  // The base's API is on, so baseUrl is its own address and not a sample
  enabled: boolean;
  // The live docs' addresses when they differ from baseUrl's own: private docs open with a signed link
  docsUrls?: { swagger: string; redoc: string };
}

const ApiDocsGuidePage: React.FC<Readonly<ApiDocsGuidePageProps>> = ({ id, baseUrl, enabled, docsUrls }) => {
  const liveDocs = liveDocsUrls(baseUrl);
  switch (id) {
    case 'introduction':
      return (
        <>
          <Text>
            The base API lets your own apps, sites and scripts read and write the records of this base.
            Tables and fields can be set up in SereniBase, or through the Manage tables, columns, constraints
            and Primary key endpoints once base management is turned on for the base.
          </Text>
          <WarningNote>
            Base management is off by default. An owner or co-owner turns it on in Developer &gt; Overview. Until
            then its endpoints answer <InlineCode>403 feature_disabled</InlineCode> and the live docs do not list
            them. Every schema change is made in the name of the user who turned the feature
            on, and cannot touch system columns.
          </WarningNote>
          <div className="space-y-2">
            <CodePanel code={baseUrl} kind="plain" label="base URL" lineNumbers={false} header={<PanelTitle>Base URL</PanelTitle>} />
            <p className="text-xs text-secondary">
              {enabled
                ? 'This is your base\'s address; the examples below use it. Every endpoint path is added to it.'
                : 'The API is not turned on for this base yet, so the examples use a sample address. An owner or co-owner can turn it on from a base card\'s ⋯ menu → Base API.'}
            </p>
          </div>
          <div className="space-y-3">
            <SubHeading>API keys and users</SubHeading>
            <Text>
              Every request needs an API key of this base in the <InlineCode>X-Api-Key</InlineCode> header. Make keys in
              Developer &gt; API keys.
            </Text>
            <Bullets>
              <Bullet>A public key (<InlineCode>pk_</InlineCode>) is for apps. Roles &amp; rules decide what it can do, and a table without rules is locked.</Bullet>
              <Bullet>
                To act as a user of your app, log them in with App login and also send their access token as{' '}
                <InlineCode>Authorization: Bearer</InlineCode>. Without one, the rules of Anonymous apply.
              </Bullet>
              <Bullet>
                A secret key (<InlineCode>sk_</InlineCode>) is for servers. It reads and writes every record, so never put it in an app.
                Base management needs a secret key that is allowed to make schema changes.
              </Bullet>
              <Bullet>expand and filters on a linked record&apos;s field (Customer.Country) also need read access to the linked table.</Bullet>
              <Bullet>Rules for own rows show a user only the records they own; another user’s record is <InlineCode>404</InlineCode>. A secret key can set <InlineCode>owner</InlineCode> when it writes a record.</Bullet>
            </Bullets>
          </div>
          <WarningNote>
            The live docs show the names of tables and fields, but no records. The docs of a new base are private: they open
            from SereniBase, with a link you make in Developer &gt; Documentation, or with a secret key. An owner or
            co-owner can make them public for everyone with the address.
          </WarningNote>
          <div className="space-y-3">
            <SubHeading>Endpoints</SubHeading>
            <DocTable
              head={['Method', 'Path', 'What it does']}
              rows={ENDPOINT_SUMMARY.map((e) => [
                <MethodBadge key="m" method={e.method} />,
                <code key="p" className="font-mono text-xs text-primary break-all">{e.path}</code>,
                e.does,
              ])}
            />
          </div>
          <div className="space-y-3">
            <SubHeading>Every request</SubHeading>
            <Bullets>
              <Bullet>Send bodies as JSON with the header <InlineCode>Content-Type: application/json</InlineCode>. Every response is JSON.</Bullet>
              <Bullet>Changes to tables and fields apply to the next request. After the API is turned back on, it can take up to 10 seconds to answer again.</Bullet>
              <Bullet>
                Browser apps can call it from any website until you add allowed websites in Login settings. From then on a
                public key works only on the websites listed. No cookies are used.
              </Bullet>
              <Bullet>
                Every response has an <InlineCode>X-Request-Id</InlineCode> header. You can send your own (up to 64
                letters, digits, _ or -) to find a request in the server logs.
              </Bullet>
              <Bullet>The cURL examples are for macOS and Linux terminals. On Windows, run them in Git Bash or WSL, or use the JavaScript examples.</Bullet>
            </Bullets>
          </div>
        </>
      );
    case 'live-docs':
      return (
        <>
          <Text>
            This page explains the API with sample data. Your base also serves docs built from its own
            tables and fields: each table's real field names, types and select options, and what can be written.
            They update as soon as a table changes.
          </Text>
          <DocTable
            head={['Page', 'Address', 'Use it to']}
            rows={[
              ['Swagger UI', <code key="a" className="font-mono text-xs text-primary break-all">{liveDocs.swagger}</code>, 'Try requests from the browser'],
              ['ReDoc', <code key="a" className="font-mono text-xs text-primary break-all">{liveDocs.redoc}</code>, 'Read the reference for every table'],
              ['OpenAPI spec', <code key="a" className="font-mono text-xs text-primary break-all">{liveDocs.spec}</code>, 'Import into Postman or Insomnia, or generate code'],
            ]}
          />
          <Bullets>
            <Bullet>Swagger UI's "Try it out" sends real requests: changes it makes are saved in your tables. Enter your key with Authorize first.</Bullet>
          </Bullets>
          {enabled ? (
            <div data-no-export><LiveDocsLinks urls={docsUrls ?? liveDocs} /></div>
          ) : (
            <p className="text-xs text-secondary">The addresses above are samples. Turn the API on to open your base's live docs.</p>
          )}
        </>
      );
    case 'responses':
      return (
        <>
          <Text>
            Every response has the same three parts: <InlineCode>data</InlineCode> is the result (null on errors),{' '}
            <InlineCode>error</InlineCode> is null on success, and <InlineCode>meta</InlineCode> has the request ID,
            plus paging details on lists. Reads, updates and deletes return 200; creates return 201.
          </Text>
          <CodePanel code={JSON.stringify(RESPONSE_EXAMPLES.one, null, 2)} kind="json" label="one item response" header={<PanelTitle>One item</PanelTitle>} />
          <CodePanel code={JSON.stringify(RESPONSE_EXAMPLES.list, null, 2)} kind="json" label="list response" header={<PanelTitle>A list of records</PanelTitle>} />
          <CodePanel code={JSON.stringify(RESPONSE_EXAMPLES.error, null, 2)} kind="json" label="error response" header={<PanelTitle>An error</PanelTitle>} />
        </>
      );
    case 'ids-and-names':
      return (
        <>
          <DocTable
            head={['Prefix', 'Identifies', 'Example']}
            rows={ID_PREFIXES.map((p) => [
              <InlineCode key="p">{p.prefix}</InlineCode>,
              p.what,
              <code key="e" className="font-mono text-xs text-primary break-all">{p.example}</code>,
            ])}
          />
          <Bullets>
            <Bullet>Wherever a path has {'{table}'}, and wherever you name a field, you can use the name or the ID.</Bullet>
            <Bullet>Names are exact and case-sensitive. Encode them in URLs: <InlineCode>Sales%20Team</InlineCode>, <InlineCode>In%2FOut</InlineCode>.</Bullet>
            <Bullet>If two items share a name you get <InlineCode>409 ambiguous_name</InlineCode> with their IDs. IDs never change, so apps that must survive renames should use them.</Bullet>
          </Bullets>
        </>
      );
    case 'field-values':
      return (
        <>
          <Text>
            What to send for each field type, and which filter operators it supports. Values come back in the
            same form. <InlineCode>null</InlineCode> empties a field.
          </Text>
          <DocTable
            head={['Type', 'Send', 'Example', 'Filter operators']}
            rows={FIELD_VALUES.map((f) => [
              <InlineCode key="t">{f.type}</InlineCode>,
              f.write,
              <code key="e" className="font-mono text-xs text-primary whitespace-nowrap">{f.example}</code>,
              f.filters,
            ])}
          />
          <div className="space-y-3">
            <SubHeading>Read-only fields</SubHeading>
            <Text>These come back in records but can't be sent when creating or updating.</Text>
            <DocTable
              head={['Type', 'Comes back as']}
              rows={READ_ONLY_VALUES.map((f) => [<InlineCode key="t">{f.type}</InlineCode>, f.read])}
            />
          </div>
          <Bullets>
            <Bullet>Records can be sorted by any field except multi_select, links, lookup, formula, attachment and json fields, and user fields that hold several users.</Bullet>
            <Bullet>A single user, created_by and last_modified_by field filters like text; a user field holding several users takes contains (one user ID) and is_null. created_time and last_modified_time filter like date_time (RFC 3339 with a time zone).</Bullet>
            <Bullet>Lookup fields filter through their link (a record matches when one of its linked records does) but can&apos;t be sorted by. Formula fields aren&apos;t in the API yet. Attachment and json fields can&apos;t be filtered.</Bullet>
            <Bullet>search looks in text, long_text, email, url, phone_number and single_select fields.</Bullet>
          </Bullets>
        </>
      );
    case 'column-types':
      return (
        <>
          <Text>
            The <InlineCode>uidt</InlineCode> of a column decides what it holds. This is every type you can add through the API, the{' '}
            <InlineCode>meta</InlineCode> it needs when you add it yourself, and the types that only the SereniBase app can create. What to send in
            records is under Field values.
          </Text>
          <DocTable
            head={['uidt', 'Shown as', 'Used for', 'meta to send', 'Body to add it']}
            rows={COLUMN_TYPES.map((t) => [
              <InlineCode key="u">{t.uidt}</InlineCode>,
              <InlineCode key="a">{t.apiType}</InlineCode>,
              t.purpose,
              t.meta,
              <code key="e" className="font-mono text-xs text-primary break-all">{JSON.stringify(t.example)}</code>,
            ])}
          />
          <div className="space-y-3">
            <SubHeading>Constraints and type changes</SubHeading>
            <Text>
              <InlineCode>default</InlineCode> and <InlineCode>id_generation</InlineCode> go in <InlineCode>meta</InlineCode>;{' '}
              <InlineCode>unique</InlineCode> and <InlineCode>check</InlineCode> go in <InlineCode>constraints</InlineCode>, in Add a column or Change a column.
              A column can be changed to the types listed; values that cannot be converted become empty (preview it with <InlineCode>?dry_run=true</InlineCode>).
            </Text>
            <DocTable
              head={['uidt', 'Settings and constraints', 'Can be changed to']}
              rows={COLUMN_TYPES.map((t) => [<InlineCode key="u">{t.uidt}</InlineCode>, t.constraints, t.changeTo])}
            />
          </div>
          <div className="space-y-3">
            <SubHeading>Only in the SereniBase app</SubHeading>
            <Text>
              These types answer <InlineCode>422 type_not_supported</InlineCode> when you add a column or change a column to one of them. Create them
              in the app; the API then treats them as described.
            </Text>
            <DocTable
              head={['uidt', 'What it is', 'Why the API refuses it']}
              rows={COLUMN_TYPES_NOT_ALLOWED.map((t) => [<InlineCode key="u">{t.uidt}</InlineCode>, t.what, t.why])}
            />
          </div>
          <Bullets>
            <Bullet>uidt is not case sensitive: <InlineCode>longtext</InlineCode> and <InlineCode>longText</InlineCode> are the same type. An unknown name answers 422 validation_failed.</Bullet>
            <Bullet>Links and lookups cannot change type, and no other type can be changed into them.</Bullet>
            <Bullet>Every table has system columns (Id, Created Time, Last Modified Time and the like). They cannot be changed, moved or deleted.</Bullet>
          </Bullets>
        </>
      );
    case 'safe-retries':
      return (
        <>
          <Text>
            If a create or bulk delete times out, you can't tell whether it worked. Send an{' '}
            <InlineCode>Idempotency-Key</InlineCode> header with POST /records (create) and POST /records/delete: a retry
            with the same key and body gets the first response again instead of writing twice. Other requests
            ignore the header: reads are safe to retry, and PATCH sets the same values again.
          </Text>
          <Bullets>
            <Bullet>Use a new key for each new request, up to 255 characters. Keys are kept for 24 hours.</Bullet>
            <Bullet>A retry while the first request is still running gets <InlineCode>409 conflict</InlineCode>; try again shortly.</Bullet>
          </Bullets>
        </>
      );
    case 'errors':
      return (
        <>
          <Text>
            Errors use the same response shape, with a <InlineCode>code</InlineCode> to check in your app, a{' '}
            <InlineCode>message</InlineCode> for people, and sometimes <InlineCode>details</InlineCode>: one entry
            per problem, with the <InlineCode>field</InlineCode>, record <InlineCode>id</InlineCode> or bulk{' '}
            <InlineCode>index</InlineCode> it is about.
          </Text>
          <DocTable
            head={['Code', 'HTTP', 'When']}
            rows={ERROR_CODES.map((e) => [<InlineCode key="c">{e.code}</InlineCode>, e.status, e.when])}
          />
        </>
      );
    case 'limits':
      return (
        <>
          <Bullets>
            <Bullet>Requests per minute by default: 60 for a visitor who isn&apos;t signed in (per IP address), 120 for a signed-in app user, 600 for a secret key. X-RateLimit-Remaining says how many are left. Over that you get 429; wait for the seconds in Retry-After.</Bullet>
            <Bullet>All callers of a base together: 3000 requests per minute by default.</Bullet>
            <Bullet>App login: 20 sign-ups, log-ins and email requests per minute for one client address.</Bullet>
            <Bullet>100 records per create, update or delete request.</Bullet>
            <Bullet>200 records per page; 50 when limit is not given.</Bullet>
            <Bullet>Reads (list, find, aggregate and get one record) stop after 10 seconds with <InlineCode>503 query_timeout</InlineCode>.</Bullet>
            <Bullet>Filters: 50 conditions per request, filter[...] and where together; where groups nested up to 5 deep. An in list takes 100 values (200 for id). A condition on a linked record&apos;s field (Customer.Country) may match at most 1000 linked records. search: 200 characters and 10 words.</Bullet>
            <Bullet>sort: 5 fields, each once (the id tie-breaker added at the end doesn't count; fields after id are ignored).</Bullet>
            <Bullet>Aggregate: 10 metrics, 3 group_by fields (each once, and one link or multi-select field per request), and up to 1000 groups per answer (meta.has_more says there are more).</Bullet>
            <Bullet>A request body can be at most 10 MB (413 payload_too_large).</Bullet>
            <Bullet>expand: 2 levels, 5 link fields per request, the first 100 linked records of each link, and 5,000 linked records per request.</Bullet>
          </Bullets>
        </>
      );
    default:
      return null;
  }
};

export default ApiDocsGuidePage;
