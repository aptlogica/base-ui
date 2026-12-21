// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import Papa, { type ParseError, type ParseResult } from 'papaparse';
import { FieldType } from '../../../types/fieldTypes';
import type { ImportCleanedKey, ImportCleanedView, ImportColumnMapping, ImportPreview, ImportPreviewColumn } from './ImportTypes';
import { normalizeImportFieldType } from './importFieldConfig';
import { isAttachmentColumn } from './attachmentColumns';
import { normalizeImportCellValue } from './importCellValue';
import { inferImportDefaultValue, inferImportFieldType } from './importTypeInference';

const EMPTY_VALUE = '';

const slugifyColumnName = (value: string): string => {
  const chars: string[] = [];
  let lastWasUnderscore = false;

  for (const ch of value.trim().toLowerCase()) {
    const isAlnum = (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9');
    if (isAlnum) {
      chars.push(ch);
      lastWasUnderscore = false;
    } else if (!lastWasUnderscore) {
      chars.push('_');
      lastWasUnderscore = true;
    }
  }

  let normalized = chars.join('');
  while (normalized.startsWith('_')) {
    normalized = normalized.slice(1);
  }
  while (normalized.endsWith('_')) {
    normalized = normalized.slice(0, -1);
  }

  return normalized || 'column';
};

const makeUniqueKey = (label: string, seen: Set<string>, fallbackIndex: number): string => {
  const base = slugifyColumnName(label || `column_${fallbackIndex + 1}`);
  let next = base;
  let count = 2;

  while (seen.has(next)) {
    next = `${base}_${count}`;
    count += 1;
  }

  seen.add(next);
  return next;
};

const isJsonPreviewEnvelope = (value: unknown): value is { data: unknown[] } => {
  return Boolean(value) && typeof value === 'object' && Array.isArray((value as { data?: unknown[] }).data);
};

const isBlankCsvRow = (row: Record<string, unknown>): boolean =>
  Object.values(row).every((value) => value === null || value === undefined || String(value as string | number | boolean | bigint).trim() === '');

/** Makes the columns and rows of a preview: `valuesOf` gives the values a column's type is guessed from */
const assemblePreview = (
  rawRows: Record<string, unknown>[],
  labels: string[],
  valuesOf: (label: string) => string[],
  totalRows: number,
  attachmentPaths?: ReadonlySet<string>
): ImportPreview => {
  const seenKeys = new Set<string>();

  const columns: ImportPreviewColumn[] = labels.map((label, index) => {
    const key = makeUniqueKey(label, seenKeys, index);
    const values = valuesOf(label);
    // in a zip, a column whose values are all files of its attachments/ folder is an attachment column, as the import makes it
    const inferredFieldType = isAttachmentColumn(values, attachmentPaths) ? FieldType.Attachment : inferImportFieldType(label, values);

    return {
      key,
      label,
      sampleValue: values[0] || EMPTY_VALUE,
      inferredFieldType,
      inferredDefaultValue: inferImportDefaultValue(inferredFieldType),
    };
  });

  const rows = mapPreviewRows(columns, rawRows);

  return { columns, rows, totalRows };
};

/** The rows of a file as the preview shows them: by column key, with the values cleaned of their outer spaces */
const mapPreviewRows = (columns: ImportPreviewColumn[], rawRows: Record<string, unknown>[]): Record<string, string>[] =>
  rawRows.map((row) => {
    const mapped: Record<string, string> = {};
    columns.forEach((column) => {
      mapped[column.key] = normalizeImportCellValue(row[column.label]);
    });
    return mapped;
  });

const buildPreviewFromRows = (rawRows: Record<string, unknown>[], preferredLabels?: string[]): ImportPreview => {
  const discoveredLabels = preferredLabels?.length
    ? preferredLabels
    : Array.from(new Set(rawRows.flatMap((row) => Object.keys(row || {}))));

  return assemblePreview(
    rawRows,
    discoveredLabels,
    (label) => rawRows.map((row) => normalizeImportCellValue(row[label])).filter(Boolean),
    rawRows.length
  );
};

const parseJsonPreview = async (file: File): Promise<ImportPreview> => {
  const text = await file.text();
  const parsed: unknown = JSON.parse(text);

  let data: unknown[];
  if (Array.isArray(parsed)) {
    data = parsed;
  } else if (isJsonPreviewEnvelope(parsed)) {
    data = parsed.data;
  } else {
    data = [];
  }

  if (data.length === 0) {
    return { columns: [], rows: [], totalRows: 0 };
  }

  const normalizedRows = data
    .filter((row): row is Record<string, unknown> => row !== null && typeof row === 'object' && !Array.isArray(row));

  const labels = Array.from(new Set(normalizedRows.flatMap((row) => Object.keys(row))));
  return buildPreviewFromRows(normalizedRows, labels);
};

const CSV_DELIMITERS = [',', ';', '\t', '|'];
const DELIMITER_PEEK_BYTES = 4096;

/**
 * Finds the delimiter of a CSV file from its first line: the one of , ; tab | that appears most outside double quotes.
 * A tie, or none of them (a single column), gives the comma. The server applies the same rule when it imports the
 * file, so the preview and the import agree.
 */
export const detectCsvDelimiter = (text: string): string => {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/, 1)[0] ?? '';
  const counts: Record<string, number> = {};
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      counts[ch] = (counts[ch] ?? 0) + 1;
    }
  }
  let best = ',';
  let bestCount = 0;
  for (const candidate of CSV_DELIMITERS) {
    if ((counts[candidate] ?? 0) > bestCount) {
      best = candidate;
      bestCount = counts[candidate];
    }
  }
  return best;
};

/** Reads the start of a file and detects its delimiter */
const detectFileDelimiter = (file: File): Promise<string> =>
  file
    .slice(0, DELIMITER_PEEK_BYTES)
    .text()
    .then(detectCsvDelimiter)
    // a file that can't be peeked is read with the comma, as before
    .catch(() => ',');

const parseCsvPreview = async (file: File): Promise<ImportPreview> => {
  const delimiter = await detectFileDelimiter(file);
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, unknown>>(file, {
      delimiter,
      header: true,
      skipEmptyLines: false,
      dynamicTyping: false,
      transformHeader: (header: string) => header.trim(),
      complete: (results: ParseResult<Record<string, unknown>>) => {
        const fatalError = results.errors.find(
          (err: ParseError) => typeof err.message === 'string' && !err.message.toLowerCase().includes('too few fields')
        );
        if (fatalError) {
          reject(new Error(fatalError.message || 'Failed to parse CSV file'));
          return;
        }

        const rows = results.data.filter(
          (row): row is Record<string, unknown> => row !== null && typeof row === 'object'
        );

        // A final line break is a record separator, not an extra data row. Keep blank rows
        // inside the file for the cleanup options, but drop blank records at the very end.
        while (rows.length > 0 && isBlankCsvRow(rows.at(-1) as Record<string, unknown>)) rows.pop();

        resolve(buildPreviewFromRows(rows, results.meta.fields || undefined));
      },
      error: (error: Error) => reject(error),
    });
  });
};

/** How many rows of a file the streaming preview keeps to show */
export const STREAM_PREVIEW_ROWS = 100;
/** How many non-empty values of a column its type is guessed from: the same number the Single review uses */
export const STREAM_SAMPLE_VALUES = 20;
/** The size of the pieces a file is read in */
const STREAM_CHUNK_BYTES = 1024 * 1024;

type StreamingOptions = {
  /** Called with the bytes read so far, for a progress bar */
  onProgress?: (bytesRead: number) => void;
  signal?: AbortSignal;
  /** The files in the attachments/ folder of the zip the file came from: a column that names them is an attachment column */
  attachmentPaths?: ReadonlySet<string>;
};

/** A 53-bit hash of a text (cyrb53): a row is told apart from the rows before it by this, so they need not be kept */
const hashText = (text: string): number => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  const mix = (unit: number) => {
    h1 = Math.imul(h1 ^ unit, 2654435761);
    h2 = Math.imul(h2 ^ unit, 1597334677);
  };
  for (let i = 0; i < text.length; i++) {
    const point = text.codePointAt(i) ?? 0;
    if (point > 0xffff) {
      // a character outside the basic plane is mixed as its two UTF-16 units, as before
      const offset = point - 0x10000;
      mix(0xd800 + (offset >> 10));
      mix(0xdc00 + (offset & 0x3ff));
      i++;
    } else {
      mix(point);
    }
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
};

/**
 * Follows the rows of a file as they are read and keeps, for each combination of the two cleaning switches that look at
 * rows, the first rows it would have and how many rows in all. A row is empty when all its cells are blank after the outer
 * spaces are trimmed, and repeats an earlier row when its trimmed cells are the same: the rule the grid of the Single review
 * applies to the rows it holds, here applied to every row of the file.
 */
const createCleaningCounter = (keep: number) => {
  const views: Record<ImportCleanedKey, { rows: Record<string, unknown>[]; count: number }> = {
    plain: { rows: [], count: 0 },
    empty: { rows: [], count: 0 },
    duplicates: { rows: [], count: 0 },
    both: { rows: [], count: 0 },
  };
  const seen = new Set<number>();
  const add = (key: ImportCleanedKey, row: Record<string, unknown>) => {
    const view = views[key];
    view.count += 1;
    if (view.rows.length < keep) view.rows.push(row);
  };
  return {
    add(row: Record<string, unknown>, labels: string[]) {
      const values = labels.map((label) => normalizeImportCellValue(row[label]));
      const isEmpty = values.every((v) => v === '');
      // the first time these cells are seen; counted over every row, empty ones included (the empty row is then the first
      // of its kind, and a later empty row is a repeat of it)
      const hash = hashText(values.join('\u001f'));
      const isNew = !seen.has(hash);
      if (isNew) seen.add(hash);
      add('plain', row);
      if (!isEmpty) add('empty', row);
      if (isNew) add('duplicates', row);
      if (isNew && !isEmpty) add('both', row);
    },
    result: (): Record<ImportCleanedKey, { rows: Record<string, unknown>[]; count: number }> => views,
  };
};

/**
 * Collects the preview of one table while its rows go by (a CSV file read in pieces, or a sheet of a workbook): the first
 * STREAM_PREVIEW_ROWS rows to show, the first STREAM_SAMPLE_VALUES non-empty values of each column to guess its type with
 * (the same guess, from the same number of values, as the preview of the Single review), the number of rows, and, for each
 * combination of "remove empty rows" and "remove duplicate records", the first rows it leaves and how many rows that is in
 * all, counted over every row (a fingerprint of each distinct row is held to find the repeats). Rows are passed in as
 * they come and are not kept past that.
 */
export const createPreviewCollector = (attachmentPaths?: ReadonlySet<string>) => {
  let labels: string[] = [];
  const rows: Record<string, unknown>[] = [];
  const samples = new Map<string, string[]>();
  const counter = createCleaningCounter(STREAM_PREVIEW_ROWS);
  let total = 0;
  return {
    hasLabels: () => labels.length > 0,
    setLabels(next: string[]) {
      labels = next;
      labels.forEach((label) => samples.set(label, []));
    },
    add(row: Record<string, unknown>) {
      total += 1;
      if (rows.length < STREAM_PREVIEW_ROWS) rows.push(row);
      counter.add(row, labels);
      for (const label of labels) {
        const values = samples.get(label);
        if (values && values.length < STREAM_SAMPLE_VALUES) {
          const value = normalizeImportCellValue(row[label]);
          if (value) values.push(value);
        }
      }
    },
    finish(): ImportPreview {
      const preview = assemblePreview(rows, labels, (label) => samples.get(label) ?? [], total, attachmentPaths);
      const counted = counter.result();
      const cleaned = {} as Record<ImportCleanedKey, ImportCleanedView>;
      for (const key of Object.keys(counted) as ImportCleanedKey[]) {
        cleaned[key] = { rows: mapPreviewRows(preview.columns, counted[key].rows), count: counted[key].count };
      }
      return { ...preview, cleaned };
    },
  };
};

/** The preview of a CSV file of any size. The file is read in pieces; see createPreviewCollector for what is kept. */
export const buildImportPreviewStreaming = async (file: File, options: StreamingOptions = {}): Promise<ImportPreview> => {
  const delimiter = await detectFileDelimiter(file);
  return new Promise((resolve, reject) => {
    const collector = createPreviewCollector(options.attachmentPaths);
    let failed = false;

    Papa.parse<Record<string, unknown>>(file, {
      delimiter,
      header: true,
      skipEmptyLines: false,
      dynamicTyping: false,
      chunkSize: STREAM_CHUNK_BYTES,
      transformHeader: (header: string) => header.trim(),
      chunk: (results: ParseResult<Record<string, unknown>>, parser) => {
        if (options.signal?.aborted) {
          failed = true;
          parser.abort();
          reject(new DOMException('Cancelled', 'AbortError'));
          return;
        }
        // a ragged row, and a file with one column (no delimiter to find: the comma is used) are not errors
        const fatalError = results.errors.find(
          (err: ParseError) =>
            typeof err.message === 'string' && err.code !== 'UndetectableDelimiter' && !err.message.toLowerCase().includes('too few fields')
        );
        if (fatalError) {
          failed = true;
          parser.abort();
          reject(new Error(fatalError.message || 'Failed to parse CSV file'));
          return;
        }
        if (!collector.hasLabels() && results.meta.fields) {
          collector.setLabels(results.meta.fields);
        }
        for (const row of results.data) {
          if (row === null || typeof row !== 'object') continue;
          collector.add(row);
        }
        options.onProgress?.(results.meta.cursor ?? 0);
      },
      complete: () => {
        if (failed) return;
        options.onProgress?.(file.size);
        resolve(collector.finish());
      },
      error: (error: Error) => {
        failed = true;
        reject(error);
      },
    });
  });
};

export const buildImportPreview = async (file: File): Promise<ImportPreview> => {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.json')) {
    return parseJsonPreview(file);
  }

  if (lowerName.endsWith('.csv')) {
    return parseCsvPreview(file);
  }

  throw new Error('Preview is currently available for CSV and JSON files only.');
};

// Titles of the system columns every table has. An imported column can't share one of them, so it is renamed
// here, the same way the server does: "id" becomes "id (1)".
const SYSTEM_COLUMN_TITLES = new Set(['id', 'created time', 'last modified time', 'created by', 'last modified by']);

export const avoidSystemColumnTitle = (title: string): string => {
  const trimmed = title.trim();
  if (!SYSTEM_COLUMN_TITLES.has(trimmed.toLowerCase())) return title;
  let index = 1;
  while (SYSTEM_COLUMN_TITLES.has(`${trimmed} (${index})`.toLowerCase())) index += 1;
  return `${trimmed} (${index})`;
};

export const buildInitialMappings = (preview: ImportPreview): Record<string, ImportColumnMapping> => {
  const mappings: Record<string, ImportColumnMapping> = {};

  preview.columns.forEach((column) => {
    // a Time is guessed from the name of the column alone, so it is not the first choice: the user picks it in the review, and
    // the values are then checked. Date and DateTime are only guessed when every sample is one.
    const inferred = column.inferredFieldType;
    const guessed = inferred === FieldType.Time ? FieldType.Text : inferred;
    const normalizedType = normalizeImportFieldType(guessed || FieldType.Text);
    mappings[column.key] = {
      sourceName: avoidSystemColumnTitle(column.label),
      include: true,
      fieldType: normalizedType,
      defaultValue: column.inferredDefaultValue || EMPTY_VALUE,
    };
  });

  return mappings;
};
