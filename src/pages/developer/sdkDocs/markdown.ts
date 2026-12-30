// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Reads the Markdown of the SDK documentation: headings, paragraphs, flat lists, tables, code blocks, quotes, and in
// the text bold, inline code and links. The pages come from our own repository and use nothing else.

export type Block =
  | { type: 'heading'; level: number; text: string; id: string }
  | { type: 'paragraph' | 'quote'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'code'; language: string; text: string };

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

/** The anchor GitHub gives a heading, so that a link works in both places */
export const anchorOf = (heading: string) =>
  heading.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-');

const ITEM = /^(?:-|\d+\.) /;
const starts = (line: string) => /^(#{1,4} |```|>|\|)/.test(line) || ITEM.test(line);
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export const parseMarkdown = (source: string): Block[] => {
  const lines = source.replaceAll('\r\n', '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  // The lines from here on that fit, as one list
  const take = (fits: (line: string) => boolean) => {
    const from = i;
    while (i < lines.length && fits(lines[i])) i++;
    return lines.slice(from, i);
  };
  while (i < lines.length) {
    const line = lines[i];
    const heading = /^(#{1,4}) (.+)$/.exec(line);
    if (line.trim() === '') i++;
    else if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2], id: anchorOf(heading[2]) });
      i++;
    } else if (line.startsWith('```')) {
      i++;
      const text = take((l) => !l.startsWith('```')).join('\n');
      i++;
      blocks.push({ type: 'code', language: line.slice(3).trim(), text });
    } else if (line.startsWith('>')) {
      blocks.push({ type: 'quote', text: take((l) => l.startsWith('>')).map((l) => l.replace(/^> ?/, '')).join(' ') });
    } else if (line.startsWith('|')) {
      const [head, , ...rows] = take((l) => l.startsWith('|')).map(cells);
      blocks.push({ type: 'table', head, rows });
    } else if (ITEM.test(line)) {
      blocks.push({ type: 'list', ordered: !line.startsWith('-'), items: take((l) => ITEM.test(l)).map((l) => l.replace(ITEM, '')) });
    } else {
      i++;
      blocks.push({ type: 'paragraph', text: [line, ...take((l) => l.trim() !== '' && !starts(l))].join(' ') });
    }
  }
  return blocks;
};

/** Bold text can hold code and links; code holds only text */
export const parseInline = (text: string): Inline[] => {
  const parts: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(/`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)/g)) {
    if (match.index > last) parts.push({ type: 'text', text: text.slice(last, match.index) });
    if (match[1] !== undefined) parts.push({ type: 'code', text: match[1] });
    else if (match[2] !== undefined) parts.push({ type: 'bold', text: match[2] });
    else parts.push({ type: 'link', text: match[3], href: match[4] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ type: 'text', text: text.slice(last) });
  return parts;
};
