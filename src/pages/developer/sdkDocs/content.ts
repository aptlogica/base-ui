// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import manifest from './content/docs.json';
import { parseMarkdown, type Block } from './markdown';
import { SDK_REPOSITORY } from './paths';

// The pages of the SDK documentation. content/ is a copy made by scripts/sync-sdk-docs.mjs: change the pages in the
// serenibase-app-sdk repository, not here.
const files = import.meta.glob('./content/*/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export interface SdkPage {
  id: string;
  title: string;
  blocks: Block[];
}

export interface SdkLanguage {
  id: string;
  name: string;
  package: string;
  /** Folder in the repository */
  source: string;
  groups: { title: string; pages: SdkPage[] }[];
  /** Every page, in reading order */
  pages: SdkPage[];
}

const pageOf = (language: string, id: string): SdkPage => {
  const [first, ...blocks] = parseMarkdown(files[`./content/${language}/${id}.md`] ?? '');
  return { id, title: first?.type === 'heading' ? first.text : id, blocks };
};

export const SDK_LANGUAGES: SdkLanguage[] = manifest.languages.map((language) => {
  const groups = language.groups.map((g) => ({ title: g.title, pages: g.pages.map((id) => pageOf(language.id, id)) }));
  return { ...language, groups, pages: groups.flatMap((g) => g.pages) };
});

export const PLANNED_LANGUAGES: string[] = manifest.planned;

export const findSdkPage = (languageId?: string, pageId?: string) => {
  const language = SDK_LANGUAGES.find((l) => l.id === languageId) ?? SDK_LANGUAGES[0];
  return { language, page: language.pages.find((p) => p.id === pageId) ?? language.pages[0] };
};

/** Where a link of a page leads: to another page of the documentation, or to an address outside the app */
export const resolveSdkLink = (href: string, language: string, page: string): { page: string; hash?: string } | { url: string } => {
  if (/^https?:/.test(href)) return { url: href };
  const [path, hash] = href.split('#');
  if (path === '') return { page, hash };
  const name = /^([\w-]+)\.md$/.exec(path)?.[1];
  if (name) return { page: name, hash };
  return { url: new URL(href, `${SDK_REPOSITORY}/blob/main/docs/${language}/${page}.md`).href };
};

const SAMPLE_URL = 'https://api.example.com/api/v1/bs_8f3k2m9qx7';
const SAMPLE_KEY = 'pk_live_...';

/** The samples with the address and public key of the base. A secret key is never filled in */
export const fillSdkCode = (text: string, base?: string, publicKey?: string) => {
  // One sample gives the server's address and the base's ID separately
  const [, server, baseId] = /^(.*)\/api\/v1\/([^/]+)$/.exec(base ?? '') ?? [];
  const values = { [SAMPLE_URL]: base, 'https://api.example.com': server, bs_8f3k2m9qx7: baseId, [SAMPLE_KEY]: publicKey };
  return Object.entries(values).reduce((code, [sample, value]) => (value ? code.replaceAll(sample, () => value) : code), text);
};
