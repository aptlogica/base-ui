// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { ImportPreview } from './ImportTypes';
import { createPreviewCollector } from './importPreviewBuilder';

/** The name of the table of a .json file: the file name without its extension, as the server names it (and the key of its settings) */
export const jsonTableName = (fileName: string): string => {
  const base = fileName.replace(/\\/g, '/').split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  return (dot > 0 ? base.slice(0, dot) : base).trim();
};

const compareKeys = (a: string, b: string): number => {
  if (a < b) return -1;
  return a > b ? 1 : 0;
};

/** A value with the keys of every object in alphabetical order, as the server writes an object into a cell */
const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(source).sort(compareKeys).map((key) => [key, sortKeys(source[key])]));
  }
  return value;
};

/**
 * A value of the file as the text of a cell, by the rules of the import: a string as it is, a number as its digits, true or
 * false, null as nothing, a list joined with a comma (a list of the paths of attachment files with a pipe) and an object as
 * compact JSON text.
 */
export const jsonCellText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    const parts = value.map(jsonCellText).filter((part) => part !== '');
    const paths = parts.length > 0 && parts.every((part) => part.toLowerCase().startsWith('attachments/'));
    return parts.join(paths ? '|' : ',');
  }
  return JSON.stringify(sortKeys(value));
};

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * The preview of one .json file from its text, with the same rules as the import reads it: an array of row objects, or one
 * object (a table of one row); anything else is refused in the words of the server. The columns are the keys of the rows in
 * the order they first appear, and a key a row does not have is an empty cell. An envelope such as { "data": [...] } is not
 * opened: it is one row with a column "data", as the import reads it.
 */
export const buildJsonPreview = (text: string, fileName: string, attachmentPaths?: ReadonlySet<string>): ImportPreview => {
  let doc: unknown;
  try {
    doc = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new Error(`${fileName} is not valid JSON`);
  }

  let rows: Record<string, unknown>[];
  if (Array.isArray(doc)) {
    rows = doc.map((row, i) => {
      if (!isObject(row)) throw new Error(`row ${i + 1} of ${fileName} must be an object`);
      return row;
    });
  } else if (isObject(doc)) {
    if (Object.keys(doc).length === 0) throw new Error(`${fileName} is empty: it has no rows`);
    rows = [doc];
  } else {
    throw new Error(`${fileName} must be an array of objects or one object`);
  }

  const keys: string[] = [];
  const known = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!known.has(key)) {
        known.add(key);
        keys.push(key);
      }
    }
  }
  if (keys.length === 0) throw new Error(`${fileName} has no columns to review: its rows have no keys`);

  // an empty key is named like the import names an empty title
  const labels = keys.map((key, i) => key || `Column ${i + 1}`);
  const collector = createPreviewCollector(attachmentPaths);
  collector.setLabels(labels);
  for (const row of rows) {
    const record: Record<string, unknown> = {};
    keys.forEach((key, i) => {
      record[labels[i]] = jsonCellText(row[key]);
    });
    collector.add(record);
  }
  return collector.finish();
};

/** Reads a file as text (the first choice reads it in one go; the fallback is for a browser without Blob.text) */
const readText = (file: File): Promise<string> => {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read the file'));
    reader.readAsText(file);
  });
};

/**
 * The preview of a .json file, read in the browser. The file is read whole and parsed with JSON.parse (it cannot be read in
 * pieces); only the small preview is kept, and the text is dropped once it is counted. A file that cannot be read rejects
 * with a message in the words of the import.
 */
export const readJsonPreview = async (file: File, options: { signal?: AbortSignal; attachmentPaths?: ReadonlySet<string> } = {}): Promise<ImportPreview> => {
  const text = await readText(file);
  if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  return buildJsonPreview(text, file.name, options.attachmentPaths);
};
