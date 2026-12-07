// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

import type { ImportColumnMapping, ImportPreview } from './ImportTypes';
import type { OpenedSbase, SbaseField, SbaseTable, SbaseTable as Table } from './sbaseFile';
import { collectRefs, NO_SBASE_CLEANUP, type ResolvedSelection, type SbaseSelection } from './sbaseSelection';
import { cleanedTableRows } from './sbaseClean';
import { makeCellConverter, cellAsText } from './sbaseFieldType';

/** The keys of the fields of a table that are imported (the switches look at these only) */
const importedFields = (table: Table, resolved: ResolvedSelection): string[] => table.fields.filter((f) => !f.system && resolved.fieldShown[f.key]).map((f) => f.key);

/** The options of the pick step that change what is imported */
export type SbaseImportOptions = { includeData: boolean; includeAttachments: boolean; includeAutomations: boolean };

/** What the file comes to with the selection: counts for the summary, and the notes and problems of the whole file */
export type SbaseSummary = {
  tables: number;
  fields: number;
  views: number;
  rows: number;
  attachments: number;
  constraints: number;
  functions: number;
  triggers: number;
  /** What will not be imported and why (it does not block) */
  warnings: string[];
  /** What the server would refuse: Import Base is blocked while there is one */
  problems: string[];
};

/** The files of an attachment path that the server accepts: directly in attachments/ */
const ATTACHMENT_PATH = /^attachments\/[A-Za-z0-9_.-]{1,200}$/;

/** The keys the server knows as "@key": tables, fields and the relations of the link fields */
const knownKeys = (opened: OpenedSbase): Set<string> => {
  const known = new Set<string>();
  for (const t of opened.doc.schema.tables) {
    known.add(`@${t.key}`);
    for (const f of t.fields) {
      known.add(`@${f.key}`);
      if (f.uidt === 'links' && typeof f.meta?.relation_id === 'string') known.add(f.meta.relation_id);
    }
  }
  return known;
};

/** The rows of the tables that are imported, after the cleaning switches of each table */
const countImportedRows = (opened: OpenedSbase, selection: SbaseSelection, resolved: ResolvedSelection, options: SbaseImportOptions): number => {
  const { doc } = opened;
  let rows = 0;
  if (options.includeData && doc.data) {
    for (const t of doc.schema.tables) {
      if (!resolved.tableIncluded[t.key]) continue;
      const cleaned = cleanedTableRows(doc, t.key, importedFields(t, resolved), selection.tables[t.key].settings);
      rows += cleaned.rows.length;
    }
  }
  return rows;
};

/** The @keys of the tables and fields that are imported must be in the file */
const missingRefProblems = (opened: OpenedSbase, resolved: ResolvedSelection, known: Set<string>): string[] => {
  const problems: string[] = [];
  for (const t of opened.doc.schema.tables) {
    if (!resolved.tableIncluded[t.key]) continue;
    for (const f of t.fields) {
      if (f.system || !resolved.fieldIncluded[f.key]) continue;
      for (const r of collectRefs(f.meta)) {
        if (!known.has(r)) problems.push(`Field "${f.title}" of table "${t.title}" refers to ${r}, which is not in the file.`);
      }
    }
  }
  return problems;
};

/** The attachment files: the ones the file lists must be in the zip */
const checkAttachments = (opened: OpenedSbase, options: SbaseImportOptions): { attachments: number; warnings: string[]; problems: string[] } => {
  const { doc, zipNames } = opened;
  const warnings: string[] = [];
  const problems: string[] = [];
  if (!options.includeAttachments) return { attachments: 0, warnings, problems };
  const listed = options.includeData ? doc.data?.attachments ?? [] : [];
  if (!zipNames) {
    if (listed.length > 0) warnings.push(`This file is not a zip, so its ${listed.length} attachment file(s) cannot be imported.`);
    return { attachments: 0, warnings, problems };
  }
  for (const a of listed) {
    if (ATTACHMENT_PATH.test(a.path) && !zipNames.has(a.path)) problems.push(`${a.path} is not in the zip.`);
  }
  const cover = doc.base.cover;
  if (cover && ATTACHMENT_PATH.test(cover.path) && !zipNames.has(cover.path)) problems.push(`The cover image ${cover.path} is not in the zip.`);
  return { attachments: listed.length, warnings, problems };
};

/** Counts and notes for the whole file. Problems are the ones the browser can find; the server checks the whole file again when the import starts. */
export const summarizeSbase = (opened: OpenedSbase, selection: SbaseSelection, resolved: ResolvedSelection, options: SbaseImportOptions): SbaseSummary => {
  const warnings = [...resolved.notes];
  const problems = [...resolved.problems];

  const rows = countImportedRows(opened, selection, resolved, options);
  problems.push(...missingRefProblems(opened, resolved, knownKeys(opened)));
  const { attachments, warnings: attachmentWarnings, problems: attachmentProblems } = checkAttachments(opened, options);
  warnings.push(...attachmentWarnings);
  problems.push(...attachmentProblems);

  const automations = resolved.counts.functions + resolved.counts.triggers;
  if (automations > 0 && !options.includeAutomations) {
    warnings.push(`${resolved.counts.functions} trigger function(s) and ${resolved.counts.triggers} trigger(s) will not be created. Turn on “Import triggers and functions” to import them.`);
  }

  return { ...resolved.counts, rows, attachments, warnings, problems: [...new Set(problems)] };
};

/** A value of a row as the text of a cell */
const cellText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(cellText).filter(Boolean).join(', ');
  return JSON.stringify(value);
};

/** The most rows of a table the review shows */
export const SBASE_PREVIEW_ROWS = 100;

/**
 * The data preview of one table, in the shape of the grid of the other reviews: a column for each field (a field that is not
 * imported is in the mappings as not included, so the grid leaves it out), and the first 100 rows.
 */
export const buildSbaseTablePreview = (
  opened: OpenedSbase,
  table: SbaseTable,
  selection: SbaseSelection,
  resolved: ResolvedSelection,
  includeData: boolean,
  newType: Record<string, string> = {}
): { preview: ImportPreview; mappings: Record<string, ImportColumnMapping> } => {
  const fields: SbaseField[] = table.fields.filter((f) => !f.system);
  const choice = selection.tables[table.key];
  const mappings: Record<string, ImportColumnMapping> = {};
  for (const f of fields) {
    mappings[f.key] = { sourceName: choice?.fields[f.key]?.title ?? f.title, include: resolved.fieldShown[f.key], fieldType: newType[f.key] ?? choice?.fields[f.key]?.uidt ?? f.uidt, defaultValue: choice?.fields[f.key]?.defaultValue ?? '' };
  }
  // the rows as they will be imported: after the switches of the table (trim, remove empty rows, remove duplicates)
  const cleaned = includeData ? cleanedTableRows(opened.doc, table.key, importedFields(table, resolved), choice?.settings ?? NO_SBASE_CLEANUP) : { rows: [], empty: 0, duplicates: 0 };
  const source = cleaned.rows;
  // a field with another type shows its values as they will be written; one that does not fit shows as it is in the file
  const convert = makeCellConverter(opened.doc, newType);
  const rows = source.slice(0, SBASE_PREVIEW_ROWS).map((row) => {
    const out: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.key in newType) {
        const r = convert(row.values ?? {}, f);
        out[f.key] = r.ok ? cellAsText(r.value) : cellText(row.values?.[f.key]);
      } else {
        out[f.key] = cellText(row.values?.[f.key]);
      }
    }
    return out;
  });
  // the grid shows "Showing N of <rows left> rows • <rows in the file> total records": the rows it is given are already cleaned
  const view = { rows, count: source.length };
  return {
    preview: {
      columns: fields.map((f) => ({ key: f.key, label: f.title, inferredFieldType: newType[f.key] ?? f.uidt })),
      rows,
      totalRows: includeData ? opened.doc.data?.row_counts?.[table.key] ?? opened.doc.data?.tables?.[table.key]?.rows.length ?? 0 : 0,
      cleaned: { plain: view, empty: view, duplicates: view, both: view },
    },
    mappings,
  };
};
