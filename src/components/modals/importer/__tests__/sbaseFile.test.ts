// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { openSbase, parseSbaseText, SBASE_MAX_BYTES } from '../sbaseFile';

const base = { base: { title: 'Shop' }, schema: { tables: [{ key: 't_a', title: 'A', fields: [{ key: 'f_a', title: 'A', uidt: 'text' }] }] } };

const zipOf = async (files: Record<string, string>, name = 'shop.sbase.zip', compress = false): Promise<File> => {
  const zip = new JSZip();
  for (const [n, text] of Object.entries(files)) zip.file(n, text);
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: compress ? 'DEFLATE' : 'STORE' });
  return new File([bytes as unknown as BlobPart], name, { type: 'application/zip' });
};

describe('openSbase', () => {
  it('reads base.sbase.json of a zip and lists the names in it, without unpacking the attachments', async () => {
    const file = await zipOf({ 'base.sbase.json': JSON.stringify(base), 'attachments/a.png': 'PNG' });
    const opened = await openSbase(file);
    expect(opened.doc.base.title).toBe('Shop');
    expect(opened.doc.schema.tables[0].key).toBe('t_a');
    expect([...opened.zipNames!].sort()).toEqual(['attachments/a.png', 'base.sbase.json']);
  });

  it('reads a plain .sbase.json, which has no zip names', async () => {
    const opened = await openSbase(new File([JSON.stringify(base)], 'shop.sbase.json'));
    expect(opened.zipNames).toBeNull();
    expect(opened.doc.schema.tables).toHaveLength(1);
  });

  it('refuses what the server refuses, in the words of the server', async () => {
    await expect(openSbase(new File(['not a zip'], 'a.zip'))).rejects.toThrow('the file is not a valid zip');
    await expect(openSbase(await zipOf({ 'other.json': '{}' }))).rejects.toThrow('the zip has no base.sbase.json');
    await expect(openSbase(await zipOf({ 'base.sbase.json': '{nope' }))).rejects.toThrow('the file is not valid JSON');
    await expect(openSbase(await zipOf({ 'base.sbase.json': '{"hello":1}' }))).rejects.toThrow('this is not a base export file');
    await expect(openSbase(await zipOf({ 'base.sbase.json': JSON.stringify({ base: { title: 'x' }, schema: { tables: [] } }) }))).rejects.toThrow('schema.tables has no tables');
  });

  it('refuses a base.sbase.json over 25 MB, whatever the size of the zip', async () => {
    const big = JSON.stringify({ ...base, pad: 'x'.repeat(SBASE_MAX_BYTES + 10) });
    const file = await zipOf({ 'base.sbase.json': big }, 'big.zip', true);
    expect(file.size).toBeLessThan(SBASE_MAX_BYTES); // the zip itself is small: only the file inside counts
    await expect(openSbase(file)).rejects.toThrow('base.sbase.json in the zip is too large');
  });

  it('refuses a plain .sbase.json over 25 MB', async () => {
    const file = new File(['{}'], 'big.sbase.json');
    Object.defineProperty(file, 'size', { value: SBASE_MAX_BYTES + 1 });
    await expect(openSbase(file)).rejects.toThrow('the file is too large');
  });
});

describe('parseSbaseText', () => {
  it('accepts a file with a byte order mark', () => {
    expect(parseSbaseText(`﻿${JSON.stringify(base)}`).base.title).toBe('Shop');
  });
});
