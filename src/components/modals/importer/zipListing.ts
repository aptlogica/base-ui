// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { LooseKind } from './looseFileCheck';
import { openZipTables } from './zipEntries';

/** One table file inside a picked .zip, as the file list shows it: its path in the zip and its unpacked size */
export type ZipListEntry = { name: string; size: number };

/**
 * Opens a picked .zip in the browser and lists its table files with their sizes, in the order the server reads them. Nothing is
 * checked here: a file that is not valid is listed too, and the review says what is wrong with it. Returns null when the zip
 * cannot be listed (it is not a valid zip, or it has no file of the kind: zipProblem tells why).
 */
export async function listZip(zip: File, kind: LooseKind): Promise<ZipListEntry[] | null> {
  let opened;
  try {
    opened = await openZipTables(zip, kind);
  } catch {
    return null;
  }
  if (!opened?.names) return null;
  const entries: ZipListEntry[] = [];
  // one entry after the other, in order: the zip counts the unpacked total as the entries come
  await opened.names.reduce<Promise<void>>(async (previous, name) => {
    await previous;
    try {
      const file = await opened.open(name);
      entries.push({ name, size: file.size });
    } catch {
      // a file that cannot be unpacked is still listed; the review tells why it cannot be read
      entries.push({ name, size: 0 });
    }
  }, Promise.resolve());
  return entries;
}

/**
 * A copy of a zip without one of its entries (a table file the user removed). Everything else, the attachments/ folder
 * included, is kept, so the server reads the copy as it would the zip.
 */
export async function zipWithout(zip: File, name: string): Promise<File> {
  const { default: JSZip } = await import('jszip');
  const z = await JSZip.loadAsync(zip);
  z.remove(name);
  const bytes = await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return new File([bytes as unknown as BlobPart], zip.name, { type: 'application/zip' });
}
