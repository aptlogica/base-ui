// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { GUIDE_CODE, fillCode } from './screens/userGuideCode';
import { GUIDE_TOPICS, type GuideTopic } from './screens/userGuideContent';

// The guide as Markdown: for the download of a base's docs (docsMarkdown.tsx) and for the file in the server's
// repository (scripts/export-guide.mjs). No React here, so that the script can load it.

export const escapeText = (text: string) => text.replace(/[\\*`<]/g, '\\$&');
export const code = (text: string) => `\`${text}\``;
export const fence = (text: string, language = '') => `\`\`\`${language}\n${text}\n\`\`\``;
export const bullets = (items: string[]) => items.map((item) => `- ${item}`).join('\n');
export const numbered = (items: string[]) => items.map((item, i) => `${i + 1}. ${item}`).join('\n');
export const heading = (level: number, text: string) => `${'#'.repeat(level)} ${text}`;

export const tableOf = (head: string[], rows: string[][]) => {
  const line = (cells: string[]) => `| ${cells.map((c) => c.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')).join(' | ')} |`;
  return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n');
};

// The only markup of the user guide is **bold**, which Markdown has too
export const topicBlocks = (t: GuideTopic, baseUrl?: string): string[] => [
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

/** The guide as one file, for people who read it outside the app. The samples show where to put address and key */
export const guideMarkdown = (): string =>
  `${[
    heading(1, 'SereniBase guide for app builders'),
    '<!-- Made from the in-app guide by base-ui/scripts/export-guide.mjs. Change the guide there, not here. -->',
    'The same guide is in the app under **Developer > Documentation**, with the address and key of your own base filled in. The reference of all requests is in [README.md](README.md).',
    heading(2, 'Contents'),
    GUIDE_TOPICS.map((t) => `- [${t.title}](#guide-${t.key})`).join('\n'),
    ...GUIDE_TOPICS.flatMap((t) => [`<a id="guide-${t.key}"></a>`, heading(2, t.title), ...topicBlocks(t).map((b) => b.replace(/^####/, '###'))]),
  ].join('\n\n')}\n`;
