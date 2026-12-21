import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { isOversizedZip, stripAttachments } from '../stripAttachments';
import { IMPORT_MAX_BYTES } from '../importFileSize';

const fileOfSize = (name: string, size: number) => {
  const f = new File(['x'], name);
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

describe('isOversizedZip', () => {
  it('is false for no file, a small zip or a big non-zip', () => {
    expect(isOversizedZip(null)).toBe(false);
    expect(isOversizedZip(fileOfSize('a.zip', 10))).toBe(false);
    expect(isOversizedZip(fileOfSize('a.csv', IMPORT_MAX_BYTES + 1))).toBe(false);
  });

  it('is true for a zip over the limit, whatever the case of its extension', () => {
    expect(isOversizedZip(fileOfSize('a.zip', IMPORT_MAX_BYTES + 1))).toBe(true);
    expect(isOversizedZip(fileOfSize('A.ZIP', IMPORT_MAX_BYTES + 1))).toBe(true);
  });
});

describe('stripAttachments', () => {
  it('removes the attachments folder and keeps everything else', async () => {
    const zip = new JSZip();
    zip.file('base.sbase.json', '{}');
    zip.file('tables/a.csv', 'a\n1');
    zip.file('attachments/one.png', 'img');
    zip.file('Attachments/two.png', 'img');
    const blob = await zip.generateAsync({ type: 'blob' });
    const input = new File([blob], 'big.sbase.zip');

    const result = await stripAttachments(input);
    expect(result.name).toBe('big.sbase.zip');
    expect(result.type).toBe('application/zip');
    const names = Object.keys((await JSZip.loadAsync(result)).files).filter((n) => !n.endsWith('/'));
    expect(names.sort()).toEqual(['base.sbase.json', 'tables/a.csv']);
  });
});
