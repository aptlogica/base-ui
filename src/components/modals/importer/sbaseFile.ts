// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

/** The parts of a Sereni Base file (.sbase.json) the review reads: the same names as the file */
export type SbaseField = {
  key: string;
  title: string;
  uidt: string;
  system?: boolean;
  meta?: Record<string, unknown>;
};
export type SbaseView = { key: string; title: string; type?: string; table?: string; meta?: Record<string, unknown> };
export type SbaseConstraint = { type?: string; title: string; field_keys?: string[]; condition?: string };
export type SbaseFunction = { key: string; title: string; context: string };
export type SbaseTrigger = { title: string; event?: string; context: string };
export type SbaseTable = {
  key: string;
  title: string;
  fields: SbaseField[];
  views?: SbaseView[];
  primary_key?: string[];
  constraints?: SbaseConstraint[];
  functions?: SbaseFunction[];
  triggers?: SbaseTrigger[];
};
export type SbaseRow = { _rid: string; values: Record<string, unknown> };
export type SbaseDoc = {
  base: { title: string; description?: string; cover?: { path: string; filename?: string } };
  schema: { tables: SbaseTable[]; views?: SbaseView[] };
  data?: {
    row_counts?: Record<string, number>;
    tables?: Record<string, { rows: SbaseRow[] }>;
    attachments?: Array<{ ref: string; filename?: string; path: string }>;
  };
};

/** The biggest file an import takes: the same 25 MB as the server. There is no limit on the zip itself in the review, only on base.sbase.json */
export const SBASE_MAX_BYTES = 25 * 1024 * 1024;
/** More entries than this is refused, so a zip of many tiny files cannot freeze the page */
export const SBASE_MAX_ENTRIES = 10000;
/** The name of the file of a base inside the zip */
export const BASE_FILE_IN_ZIP = 'base.sbase.json';

/** A Sereni Base file that was opened: the file, and the names in its zip (null for a plain .sbase.json, which has no files) */
export type OpenedSbase = { doc: SbaseDoc; zipNames: Set<string> | null };

const tooLarge = `the file is too large: an import file may be ${SBASE_MAX_BYTES >> 20} MB`;

const readText = (blob: Blob): Promise<string> => {
  if (typeof blob.text === 'function') return blob.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('the file could not be read'));
    reader.readAsText(blob);
  });
};

/** Parses the text of base.sbase.json and checks the shape the server checks first, in the words of the server */
export const parseSbaseText = (text: string): SbaseDoc => {
  let doc: any;
  try {
    doc = JSON.parse(text.replace(/^﻿/, ''));
  } catch (e: any) {
    throw new Error(`the file is not valid JSON: ${e?.message ?? ''}`.trim());
  }
  const tables = doc?.schema?.tables;
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || !doc.base || !Array.isArray(tables)) {
    throw new Error('this is not a base export file: it has no base title and no tables');
  }
  if (tables.length === 0) throw new Error('schema.tables has no tables');
  for (const t of tables) {
    if (!t || typeof t.key !== 'string' || !Array.isArray(t.fields)) throw new Error('schema.tables: every table needs a key and its fields');
  }
  return doc as SbaseDoc;
};

/**
 * Opens a Sereni Base file in the browser: a .zip (only base.sbase.json is unpacked; the attachment files are never read)
 * or a plain .sbase.json. The library (JSZip) is only loaded for a zip. Rejects in the words of the server: not a valid zip,
 * no base.sbase.json, too large, not valid JSON.
 */
export async function openSbase(file: File): Promise<OpenedSbase> {
  if (!file.name.toLowerCase().endsWith('.zip')) {
    if (file.size > SBASE_MAX_BYTES) throw new Error(tooLarge);
    return { doc: parseSbaseText(await readText(file)), zipNames: null };
  }
  const { default: JSZip } = await import('jszip');
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error('the file is not a valid zip');
  }
  const entries = Object.values(zip.files);
  if (entries.length > SBASE_MAX_ENTRIES) throw new Error('the zip has too many files');
  const entry = zip.file(BASE_FILE_IN_ZIP);
  if (!entry) throw new Error(`the zip has no ${BASE_FILE_IN_ZIP}`);
  let blob: Blob;
  try {
    blob = await entry.async('blob');
  } catch {
    throw new Error('the zip could not be read');
  }
  if (blob.size > SBASE_MAX_BYTES) throw new Error(`${BASE_FILE_IN_ZIP} in the zip is too large`);
  const doc = parseSbaseText(await readText(blob));
  return { doc, zipNames: new Set(entries.filter((e) => !e.dir).map((e) => e.name)) };
}
