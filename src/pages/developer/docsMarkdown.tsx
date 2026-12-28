// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ApiDocsGuidePage, { GETTING_STARTED, GUIDE_PAGE_EXAMPLES, REFERENCE } from '../../components/platform/docs/ApiDocsGuidePage';
import { ENDPOINT_GROUPS, type DocEndpoint, type DocExample } from '../../components/platform/docs/apiDocsContent';
import { statusText, toCurl, toFetch, toResponse } from '../../components/platform/docs/apiDocsSnippets';
import DeveloperGuide from './screens/DeveloperGuide';
import { formatDate } from './screens/ui';
import { GUIDE_CODE, fillCode } from './screens/userGuideCode';
import { GUIDE_TOPICS, type GuideTopic } from './screens/userGuideContent';

// The User guide, the Developer guide and the API reference as one Markdown file. Nothing is written twice:
// topics and endpoints come from their data, and the pages written as components are rendered and converted.

const escapeText = (text: string) => text.replace(/[\\*`<]/g, '\\$&');
const code = (text: string) => `\`${text}\``;
const fence = (text: string, language = '') => `\`\`\`${language}\n${text}\n\`\`\``;
const bullets = (items: string[]) => items.map((item) => `- ${item}`).join('\n');
const numbered = (items: string[]) => items.map((item, i) => `${i + 1}. ${item}`).join('\n');
const heading = (level: number, text: string) => `${'#'.repeat(level)} ${text}`;

const tableOf = (head: string[], rows: string[][]) => {
  const line = (cells: string[]) => `| ${cells.map((c) => c.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')).join(' | ')} |`;
  return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n');
};

// ---- Rendered pages to Markdown: the elements the guides use ----

const BLOCKS = new Set(['DIV', 'SECTION', 'P', 'UL', 'OL', 'TABLE', 'PRE', 'H1', 'H2', 'H3', 'H4']);

// Buttons, icons and other things that are only for the screen
const isSkipped = (el: Element) => el.matches('button, svg, [aria-hidden="true"], [data-no-export]');

const inline = (node: Node): string => {
  if (node.nodeType === Node.TEXT_NODE) return escapeText((node.textContent ?? '').replace(/\s+/g, ' '));
  if (!(node instanceof Element) || isSkipped(node)) return '';
  if (node.tagName === 'CODE') return code(node.textContent ?? '');
  const text = [...node.childNodes].map(inline).join('');
  if (node.tagName === 'B' || node.tagName === 'STRONG') return `**${text}**`;
  if (node.tagName === 'A') return `[${text}](${node.getAttribute('href')})`;
  return text;
};

// CodePanel puts each line in its own div; other code is plain text
const codeBlock = (pre: Element) => {
  const lines = [...pre.querySelectorAll('code > div')];
  const text = lines.length > 0 ? lines.map((l) => l.textContent ?? '').join('\n') : (pre.textContent ?? '');
  const language = /^[{[]/.test(text) ? 'json' : /^import /m.test(text) ? 'js' : /^(?:#|curl|npm) ?/.test(text) ? 'bash' : '';
  return fence(text, language);
};

const blocksOf = (parent: Element, headingLevel: number): string[] => {
  const out: string[] = [];
  let run = '';
  const flush = () => {
    if (run.trim()) out.push(run.trim());
    run = '';
  };
  for (const node of parent.childNodes) {
    if (!(node instanceof Element) || !BLOCKS.has(node.tagName)) {
      run += inline(node);
      continue;
    }
    flush();
    if (isSkipped(node)) continue;
    const cells = (row: Element) => [...row.children].map((c) => inline(c).trim());
    switch (node.tagName) {
      case 'PRE':
        out.push(codeBlock(node));
        break;
      case 'UL':
        out.push(bullets([...node.children].map((li) => inline(li).trim())));
        break;
      case 'OL':
        out.push(numbered([...node.children].map((li) => inline(li).trim())));
        break;
      case 'TABLE':
        out.push(tableOf(cells(node.querySelector('thead tr')!), [...node.querySelectorAll('tbody tr')].map(cells)));
        break;
      case 'H1':
      case 'H2':
      case 'H3':
      case 'H4':
        out.push(heading(headingLevel, inline(node).trim()));
        break;
      default: {
        const inner = blocksOf(node, headingLevel);
        out.push(...(node.getAttribute('role') === 'note' ? [inner.join('\n\n').replace(/^/gm, '> ')] : inner));
      }
    }
  }
  flush();
  return out;
};

const rendered = (page: React.ReactElement, headingLevel: number) =>
  blocksOf(new DOMParser().parseFromString(renderToStaticMarkup(page), 'text/html').body, headingLevel);

// ---- Topics and endpoints ----

// The only markup of the user guide is **bold**, which Markdown has too
const topicBlocks = (t: GuideTopic, baseUrl: string): string[] => [
  t.what,
  ...(t.when ? [heading(4, 'When you need it'), bullets(t.when)] : []),
  ...(t.table ? [tableOf(t.table.head, t.table.rows)] : []),
  ...(t.settings ?? []).flatMap((s) => [heading(4, s.title), tableOf(s.table.head, s.table.rows)]),
  ...(t.steps ?? []).flatMap((s) => [heading(4, s.title), numbered(s.items)]),
  ...(t.example ? [heading(4, 'Example'), t.example] : []),
  ...(GUIDE_CODE[t.key] ?? []).flatMap((c) => [
    heading(4, c.title),
    ...(c.intro ? [c.intro] : []),
    ...c.samples.flatMap((s) => [`**${s.label}**`, fence(fillCode(s.text, baseUrl), s.language)]),
  ]),
  ...(t.careful ? [heading(4, 'Good to know'), bullets(t.careful)] : []),
  ...(t.faq ? [heading(4, 'Common questions'), ...t.faq.flatMap(({ q, a }) => [`**${q}**`, a])] : []),
];

const exampleBlocks = (examples: DocExample[], baseUrl: string): string[] =>
  examples.flatMap((e) => [
    `**${escapeText(e.title)}** (${statusText(e.status)})`,
    ...(e.description ? [escapeText(e.description)] : []),
    fence(toCurl(baseUrl, e), 'bash'),
    fence(toFetch(baseUrl, e), 'js'),
    fence(toResponse(e), 'http'),
  ]);

const PARAM_PLACE = { path: 'Path', query: 'Query', body: 'Body', header: 'Header' };

const endpointBlocks = (e: DocEndpoint, baseUrl: string): string[] => [
  code(`${e.method} ${e.path}`),
  escapeText(e.summary),
  ...(e.params
    ? [heading(5, 'Parameters'), tableOf(['Parameter', 'In', 'Description'], e.params.map((p) => [code(p.name), PARAM_PLACE[p.in], escapeText(p.description)]))]
    : []),
  ...(e.notes ? [heading(5, 'Good to know'), bullets(e.notes.map(escapeText))] : []),
  heading(5, 'Examples'),
  ...exampleBlocks(e.examples, baseUrl),
];

// ---- The file ----

export const docsMarkdown = ({ title, baseUrl }: { title: string; baseUrl: string }): string => {
  const contents: string[] = [];
  const body: string[] = [];
  // A heading that is also in the contents. Its own anchor, because some titles come more than once
  const entry = (level: 2 | 3 | 4, text: string, id: string) => {
    contents.push(`${'  '.repeat(level - 2)}- [${escapeText(text)}](#${id})`);
    body.push(`<a id="${id}"></a>`, heading(level, escapeText(text)));
  };

  entry(2, 'User guide', 'user-guide');
  body.push('What each part of the Developer section does, in plain language.');
  for (const t of GUIDE_TOPICS) {
    entry(3, t.title, `guide-${t.key}`);
    body.push(...topicBlocks(t, baseUrl));
  }

  // Without the base's key: the file gets passed around, and keys are revoked
  entry(2, 'Developer guide', 'developer-guide');
  body.push(...rendered(<DeveloperGuide base={baseUrl} onKeys={() => {}} />, 3));

  entry(2, 'API reference', 'api-reference');
  const guidePages = (group: string, id: string, pages: { id: string; label: string }[]) => {
    entry(3, group, id);
    for (const p of pages) {
      entry(4, p.label, `api-${p.id}`);
      body.push(...rendered(<ApiDocsGuidePage id={p.id} baseUrl={baseUrl} enabled />, 5), ...exampleBlocks(GUIDE_PAGE_EXAMPLES[p.id] ?? [], baseUrl));
    }
  };
  guidePages('Getting started', 'api-getting-started', GETTING_STARTED);
  for (const g of ENDPOINT_GROUPS) {
    entry(3, g.title, `api-group-${g.id}`);
    for (const e of g.endpoints) {
      entry(4, e.title, `api-${e.id}`);
      body.push(...endpointBlocks(e, baseUrl));
    }
  }
  guidePages('Reference', 'api-group-reference', REFERENCE);

  return `${[
    heading(1, `${escapeText(title)}: developer documentation`),
    `Base URL: ${code(baseUrl)}`,
    `Downloaded from SereniBase on ${formatDate(new Date().toISOString())}. The examples use sample data.`,
    heading(2, 'Contents'),
    contents.join('\n'),
    ...body,
  ].join('\n\n')}\n`;
};
