// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

import type { ImportCleanupOptionsState } from './ImportCleanupOptions';
import type { SbaseDoc, SbaseRow } from './sbaseFile';

/** The rows of a table after the cleaning switches, and what was left out */
export type CleanedRows = { rows: SbaseRow[]; empty: number; duplicates: number };

const isEmptyValue = (v: unknown): boolean => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/** The values of a row with the text cells trimmed (with "remove empty rows" runs of spaces inside a cell become one) */
const trimValues = (values: SbaseRow['values'], fields: string[], collapse: boolean): NonNullable<SbaseRow['values']> => {
  const out = { ...values };
  for (const k of fields) {
    const v = out[k];
    if (typeof v === 'string') out[k] = collapse ? v.trim().split(/\s+/).filter(Boolean).join(' ') : v.trim();
  }
  return out;
};

/**
 * Applies the cleaning switches of a table to its rows, as the server does (cleanRows in Go): looking at the imported fields
 * only, trim the text cells (with "remove empty rows" runs of spaces inside a cell become one), then leave out the empty
 * rows, then the rows that repeat an earlier row. The rows given are not changed.
 */
export const cleanSbaseRows = (rows: SbaseRow[], fields: string[], settings: ImportCleanupOptionsState): CleanedRows => {
  if (!settings.removeDuplicateRecords && !settings.trimExtraSpaces && !settings.removeEmptyRows) return { rows, empty: 0, duplicates: 0 };
  const out: SbaseRow[] = [];
  const seen = new Set<string>();
  let empty = 0;
  let duplicates = 0;
  for (const source of rows) {
    const values = settings.trimExtraSpaces ? trimValues(source.values ?? {}, fields, settings.removeEmptyRows) : (source.values ?? {});
    if (settings.removeEmptyRows && fields.every((k) => isEmptyValue(values[k]))) { empty += 1; continue; }
    if (settings.removeDuplicateRecords) {
      const sig = JSON.stringify(fields.map((k) => values[k] ?? null));
      if (seen.has(sig)) { duplicates += 1; continue; }
      seen.add(sig);
    }
    out.push(values === source.values ? source : { ...source, values });
  }
  return { rows: out, empty, duplicates };
};

// the cleaned rows of a table are worked out once for the same file, fields and switches (the review asks for them on every change)
const cache = new WeakMap<SbaseDoc, Map<string, CleanedRows>>();

/** The cleaned rows of one table of the file, kept while the fields and the switches stay the same */
export const cleanedTableRows = (doc: SbaseDoc, tableKey: string, fields: string[], settings: ImportCleanupOptionsState): CleanedRows => {
  const rows = doc.data?.tables?.[tableKey]?.rows ?? [];
  let perDoc = cache.get(doc);
  if (!perDoc) {
    perDoc = new Map();
    cache.set(doc, perDoc);
  }
  const key = `${tableKey}|${fields.join(',')}|${+settings.removeDuplicateRecords}${+settings.trimExtraSpaces}${+settings.removeEmptyRows}`;
  let cleaned = perDoc.get(key);
  if (!cleaned) {
    cleaned = cleanSbaseRows(rows, fields, settings);
    perDoc.set(key, cleaned);
  }
  return cleaned;
};
