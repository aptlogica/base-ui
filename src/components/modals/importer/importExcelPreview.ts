// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { ImportPreview } from './ImportTypes';
import { createPreviewCollector } from './importPreviewBuilder';

/** One sheet of a workbook, with the preview the review shows for it */
export type SheetPreview = { name: string; preview: ImportPreview };

/** A date of a cell as the preview shows it: YYYY-MM-DD, with the time when the cell has one */
export const formatExcelDate = (date: Date): string => {
  if (Number.isNaN(date.getTime())) return '';
  // Excel stores a time as a fraction of a day, so the library can give 14:29:59.999 for 14:30:00: round to the second
  const iso = new Date(Math.round(date.getTime() / 1000) * 1000).toISOString();
  const day = iso.slice(0, 10);
  const time = iso.slice(11, 19);
  return time === '00:00:00' ? day : `${day} ${time}`;
};

/**
 * A cell as text, the way the import reads it: a number as its digits, a boolean as TRUE or FALSE, a date as an ISO date
 * (the server keeps the text the cell shows, so a date can read differently in the table than here), an empty cell as ''.
 */
export const excelCellText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return formatExcelDate(value);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value as string | number | bigint).trim();
};

/**
 * The preview of one sheet from its rows (the first row holds the titles). Only what the preview needs is kept: the rows are
 * counted and the first ones held, as for a CSV file. A sheet with no cell with a value is not a table (the import leaves it
 * out), so the result is null for it.
 */
export const buildSheetPreview = (rows: unknown[][], attachmentPaths?: ReadonlySet<string>): ImportPreview | null => {
  const texts = rows.map((row) => row.map(excelCellText));
  if (texts.every((row) => row.every((cell) => cell === ''))) return null;

  const width = texts.reduce((most, row) => Math.max(most, row.length), 0);
  const header = texts[0] ?? [];
  // an empty title is named like the import names it
  const labels = Array.from({ length: width }, (_, i) => header[i] || `Column ${i + 1}`);

  const collector = createPreviewCollector(attachmentPaths);
  collector.setLabels(labels);
  for (let r = 1; r < texts.length; r += 1) {
    const record: Record<string, unknown> = {};
    labels.forEach((label, c) => {
      record[label] = texts[r][c] ?? '';
    });
    collector.add(record);
  }
  return collector.finish();
};

type ReadOptions = { signal?: AbortSignal; /** The files in the attachments/ folder of the zip the workbook came from */ attachmentPaths?: ReadonlySet<string> };

/**
 * The previews of the sheets of a .xlsx workbook, read in the browser. The library (read-excel-file) is only loaded when this
 * is called, so the rest of the app does not carry it. It reads the whole workbook (it cannot read in pieces), and each
 * sheet is then reduced to its preview, so only a small preview of every sheet is kept. Numbers are taken as the text they
 * are stored as. A sheet with no data is left out, as the import does. A workbook that cannot be read rejects with a message.
 */
export const readWorkbookPreviews = async (file: File, options: ReadOptions = {}): Promise<SheetPreview[]> => {
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

  let sheets;
  try {
    sheets = await readXlsxFile<string>(file, { parseNumber: (text: string) => text });
  } catch (e) {
    throw new Error(readFailureMessage(e));
  }
  if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

  const previews: SheetPreview[] = [];
  for (const { sheet, data } of sheets) {
    const preview = buildSheetPreview(data as unknown[][], options.attachmentPaths);
    if (preview) previews.push({ name: sheet, preview });
  }
  if (previews.length === 0) throw new Error('the workbook has no sheet with data');
  return previews;
};

/** Says why a workbook could not be read, in the words of the import where it has them */
const readFailureMessage = (error: unknown): string => {
  const text = error instanceof Error ? error.message : '';
  if (/password|encrypt/i.test(text)) return 'a password-protected workbook cannot be imported';
  return text ? `it is not a valid .xlsx workbook (${text})` : 'it is not a valid .xlsx workbook';
};
