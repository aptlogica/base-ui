// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { isTableEntry, openZipTables } from '../zipEntries';

const readText = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });

const makeZip = async (files: Record<string, string>): Promise<File> => {
  const zip = new JSZip();
  for (const [name, text] of Object.entries(files)) zip.file(name, text);
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  return new File([bytes as unknown as BlobPart], 'data.zip', { type: 'application/zip' });
};

describe('isTableEntry (the same rule as the server)', () => {
  it.each([
    ['sources.csv', 'csv', true],
    ['tables/sources.csv', 'csv', true],
    ['SOURCES.CSV', 'csv', true],
    ['attachments/x.csv', 'csv', false],
    ['__MACOSX/sources.csv', 'csv', false],
    ['tables/.hidden.csv', 'csv', false],
    ['notes.txt', 'csv', false],
    ['students.json', 'json', true],
    ['attachments/a.json', 'json', false],
    ['book.xlsx', 'xlsx', true],
    ['__MACOSX/book.xlsx', 'xlsx', false],
  ] as const)('%s as %s is %s', (name, kind, expected) => {
    expect(isTableEntry(name, kind)).toBe(expected);
  });
});

describe('openZipTables', () => {
  it('lists the table entries, sorted, and leaves out attachments and macOS files', async () => {
    const zip = await openZipTables(
      await makeZip({ 'b.csv': 'x\n1', 'a.csv': 'x\n1', 'attachments/c.csv': 'x', '__MACOSX/d.csv': 'x', 'readme.txt': 'hi' }),
      'csv'
    );
    expect(zip.names).toEqual(['a.csv', 'b.csv']);
  });

  it('lists the files of attachments/ for the attachment columns of the tables', async () => {
    const zip = await openZipTables(await makeZip({ 'a.csv': 'x', 'attachments/a1_x.pdf': 'PDF', 'attachments/sub/y.png': 'PNG' }), 'csv');
    expect([...zip.attachmentPaths]).toEqual(['attachments/a1_x.pdf']);
  });

  it('unpacks one entry to a file named by the last part of its path', async () => {
    const zip = await openZipTables(await makeZip({ 'tables/a.csv': 'name\nAna' }), 'csv');
    const file = await zip.open('tables/a.csv');
    expect(file.name).toBe('a.csv');
    expect(await readText(file)).toBe('name\nAna');
  });

  it('refuses what the server refuses', async () => {
    await expect(openZipTables(new File(['not a zip'], 'x.zip'), 'csv')).rejects.toThrow('the file is not a valid zip');
    await expect(openZipTables(await makeZip({ 'a.txt': 'x' }), 'csv')).rejects.toThrow('the zip has no .csv file');
    await expect(openZipTables(await makeZip({ 'a.csv': 'x' }), 'json')).rejects.toThrow('the zip has no .json file');
    await expect(openZipTables(await makeZip({ 'a.csv': 'x' }), 'xlsx')).rejects.toThrow('the zip has no .xlsx file');
    await expect(openZipTables(await makeZip({ 'a.xlsx': 'x', 'b.xlsx': 'y' }), 'xlsx')).rejects.toThrow('the zip has more than one .xlsx file');
  });

  it('reads a base.sbase.json inside a json zip as a table, like any other .json', async () => {
    const zip = await openZipTables(await makeZip({ 'base.sbase.json': '{}' }), 'json');
    expect(zip.names).toEqual(['base.sbase.json']);
    expect((await zip.open('base.sbase.json')).name).toBe('base.sbase.json');
  });
});

describe('the unpacked size', () => {
  it('refuses an entry that unpacks to more than 25 MB, even from a small zip', async () => {
    // compressed, so the zip file itself is tiny
    const packed = new JSZip();
    packed.file('big.csv', 'a'.repeat(26 * 1024 * 1024));
    const bytes = await packed.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    const zip = await openZipTables(new File([bytes as unknown as BlobPart], 'small.zip'), 'csv');
    await expect(zip.open('big.csv')).rejects.toThrow('may total 25 MB');
  });
});
