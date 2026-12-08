// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

import { attachmentFilePaths } from './attachmentColumns';

/** What a zip holds for each import option: one .csv or .json per table, or one .xlsx workbook */
export type ZipKind = 'csv' | 'json' | 'xlsx';

/** The biggest total the files inside a zip may unpack to. There is no limit on the .zip file itself: what counts is what is in it */
export const ZIP_UNPACKED_MAX_BYTES = 25 * 1024 * 1024;
/** More entries than this is refused, so a zip of many tiny files cannot freeze the page */
export const ZIP_MAX_ENTRIES = 10000;

/** Orders names by UTF-16 code unit, the same order as the default sort */
const compareCodeUnits = (a: string, b: string): number => {
  if (a < b) return -1;
  return a > b ? 1 : 0;
};

const EXTENSIONS: Record<ZipKind, string> = { csv: '.csv', json: '.json', xlsx: '.xlsx' };

/** The last part of a path inside a zip */
const baseName = (name: string): string => name.replace(/\\/g, '/').split('/').pop() || name;

/**
 * True when an entry of a zip is a table file (or the workbook) of this kind: the same rule as the server (isTableFile and
 * isWorkbook): not in attachments/ or __MACOSX/, not a name starting with a dot, and the right extension (case does not matter).
 */
export const isTableEntry = (name: string, kind: ZipKind): boolean => {
  const lower = name.toLowerCase();
  if (lower.startsWith('attachments/') || lower.startsWith('__macosx/') || baseName(name).startsWith('.')) return false;
  return lower.endsWith(EXTENSIONS[kind]);
};

/** A zip whose table entries were found; each one is unpacked only when it is asked for */
export type OpenedZip = {
  /** The names (paths) of the table entries, sorted as the server sorts them */
  names: string[];
  /** The files directly in the zip's attachments/ folder: an attachment column of a table names them */
  attachmentPaths: Set<string>;
  /** Unpacks one entry to a file named by the last part of its path */
  open: (name: string) => Promise<File>;
};

/**
 * Opens a zip in the browser and finds its table entries. The library (JSZip) is only loaded when this is called. Nothing is
 * unpacked yet. Rejects, in the words of the server, with: the file is not a valid zip; the zip has no .csv (.json, .xlsx) file;
 * for a workbook, the zip has more than one .xlsx file.
 */
export async function openZipTables(file: File, kind: ZipKind): Promise<OpenedZip> {
  const { default: JSZip } = await import('jszip');
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error('the file is not a valid zip');
  }
  const entries = Object.values(zip.files);
  if (entries.length > ZIP_MAX_ENTRIES) throw new Error('the zip has too many files');

  const names = entries.filter((e) => !e.dir && isTableEntry(e.name, kind)).map((e) => e.name).sort(compareCodeUnits);
  const ext = EXTENSIONS[kind];
  if (names.length === 0) throw new Error(`the zip has no ${ext} file`);
  if (kind === 'xlsx' && names.length > 1) throw new Error('the zip has more than one .xlsx file');

  let unpacked = 0;
  return {
    names,
    attachmentPaths: attachmentFilePaths(entries.filter((e) => !e.dir).map((e) => e.name)),
    open: async (name) => {
      const entry = zip.file(name);
      if (!entry) throw new Error(`${name} is not in the zip`);
      let blob: Blob;
      try {
        blob = await entry.async('blob');
      } catch {
        throw new Error(`${name} could not be read`);
      }
      // JSZip gives no reliable size before an entry is unpacked, so the sizes are counted as the entries come
      unpacked += blob.size;
      if (blob.size > ZIP_UNPACKED_MAX_BYTES || unpacked > ZIP_UNPACKED_MAX_BYTES) throw new Error(`${name} in the zip is too large: the files in a zip may total ${ZIP_UNPACKED_MAX_BYTES >> 20} MB`);
      return new File([blob], baseName(name));
    },
  };
}
