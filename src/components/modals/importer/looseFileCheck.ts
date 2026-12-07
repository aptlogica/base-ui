// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

/** The kinds of loose files an import takes several of at once, instead of one .zip */
export type LooseKind = 'csv' | 'json';

const KINDS: Record<LooseKind, { ext: string; label: string }> = {
  csv: { ext: '.csv', label: 'CSV' },
  json: { ext: '.json', label: 'JSON' },
};

/** How much of a file is read to tell a text file from a renamed binary one (the server reads the same amount) */
export const LOOSE_SNIFF_BYTES = 8192;

const isZip = (name: string): boolean => name.toLowerCase().endsWith('.zip');

/** Reads the first bytes of a file */
const readHead = async (file: File): Promise<Uint8Array> => {
  const slice = file.slice(0, LOOSE_SNIFF_BYTES);
  if (typeof slice.arrayBuffer === 'function') return new Uint8Array(await slice.arrayBuffer());
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read the file'));
    reader.readAsArrayBuffer(slice);
  });
};

/** True when the text of a file starts, after a byte-order mark and spaces, with [ or { (a table is an array of rows or one object) */
const startsLikeJson = (head: Uint8Array): boolean => {
  let i = head.length >= 3 && head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf ? 3 : 0;
  while (i < head.length && (head[i] === 0x20 || head[i] === 0x09 || head[i] === 0x0d || head[i] === 0x0a)) i += 1;
  return i < head.length && (head[i] === 0x5b || head[i] === 0x7b);
};

/**
 * Says why a file is not a usable loose file of this kind, or '' when it is. The same rules the server applies:
 * a name ending in the extension, not empty, not a name starting with a dot, real text (it does not start with the zip
 * signature and has no NUL byte), for .json a text that starts with [ or { and a name that is not .sbase.json, and not a
 * name that is already in the list (case does not matter).
 */
export async function checkLooseFile(kind: LooseKind, file: File, existingNames: string[] = []): Promise<string> {
  const { ext, label } = KINDS[kind];
  const name = file.name;
  const lower = name.toLowerCase();
  if (!lower.endsWith(ext)) return `${name} is not a ${label} file. Only ${ext} files or a .zip are supported.`;
  if (file.size === 0) return `${name} is empty.`;
  if (name.startsWith('.')) return `${name} is not a valid ${label} file name.`;
  const head = await readHead(file);
  const startsWithZip = head.length >= 2 && head[0] === 0x50 && head[1] === 0x4b; // "PK"
  if (startsWithZip || head.includes(0)) return `${name} is not a valid ${label} file.`;
  if (kind === 'json') {
    if (lower.endsWith('.sbase.json')) return `${name} is a Sereni Base file: import it with the sbase format.`;
    if (!startsLikeJson(head)) return `${name} is not a valid JSON file.`;
  }
  if (existingNames.some((n) => n.toLowerCase() === lower)) return `${name} was added twice.`;
  return '';
}

export interface LoosePickResult {
  /** What the list of chosen files is after the pick: loose files of the kind, or one zip */
  files: File[];
  zip: File | null;
  /** One message for the files that were refused; '' when all were taken */
  error: string;
}

type LooseChoice = { files: File[]; zip: File | null };

/**
 * The part of a pick that involves a .zip, which needs no reading of files and so is answered at once: one zip, two zips,
 * or a zip mixed with loose files. Returns null when the pick has no zip (then pickLooseFiles checks the files).
 */
export function pickLooseZip(kind: LooseKind, picked: File[], current: LooseChoice): LoosePickResult | null {
  const zips = picked.filter((f) => isZip(f.name));
  const others = picked.filter((f) => !isZip(f.name));
  if (zips.length === 0) return null;
  if (zips.length > 1) return { ...current, error: 'Choose only one .zip.' };
  // a zip and loose files picked together is refused; a zip picked after loose files replaces them
  if (others.length > 0) return { ...current, error: `Choose either ${KINDS[kind].label} files or one .zip, not both.` };
  return { files: [], zip: zips[0], error: '' };
}

/**
 * Applies a pick or drop of files to what is already chosen, by the rules of the Multiple CSV and the JSON options:
 * several .csv (or .json) files, or one .zip, never both at once and never two zips; a new pick of the other kind replaces
 * what was chosen (a zip, then loose files: the zip is dropped). Every file is checked with checkLooseFile.
 * Files that fail are left out and named in the message; the ones that pass are taken.
 */
export async function pickLooseFiles(kind: LooseKind, picked: File[], current: LooseChoice): Promise<LoosePickResult> {
  const withZip = pickLooseZip(kind, picked, current);
  if (withZip) return withZip;
  if (picked.length === 0) return { ...current, error: '' };

  // loose files picked after a zip replace the zip
  const accepted = current.zip ? [] : [...current.files];
  const errors: string[] = [];
  for (const file of picked) {
    const problem = await checkLooseFile(kind, file, accepted.map((f) => f.name));
    if (problem) errors.push(problem);
    else accepted.push(file);
  }
  return { files: accepted, zip: null, error: errors.join(' ') };
}
