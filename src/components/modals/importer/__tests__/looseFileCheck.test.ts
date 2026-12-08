import { describe, it, expect } from 'vitest';
import { checkLooseFile, pickLooseFiles, pickLooseZip } from '../looseFileCheck';

const file = (name: string, content: BlobPart = 'Name\nAcme\n') => new File([content], name);
const bytes = (...b: number[]) => new Uint8Array(b);

describe('checkLooseFile for csv', () => {
  it('accepts a csv, whatever the letter case of the extension', async () => {
    expect(await checkLooseFile('csv', file('a.csv'))).toBe('');
    expect(await checkLooseFile('csv', file('A.CSV'))).toBe('');
  });

  it('refuses a name that does not end in .csv, naming the file', async () => {
    expect(await checkLooseFile('csv', file('report.xlsx'))).toBe('report.xlsx is not a CSV file. Only .csv files or a .zip are supported.');
  });

  it('refuses an empty file and a name starting with a dot', async () => {
    expect(await checkLooseFile('csv', file('e.csv', ''))).toBe('e.csv is empty.');
    expect(await checkLooseFile('csv', file('.h.csv'))).toBe('.h.csv is not a valid CSV file name.');
  });

  it('refuses a zip or a binary file renamed .csv', async () => {
    expect(await checkLooseFile('csv', file('z.csv', bytes(0x50, 0x4b, 3, 4)))).toBe('z.csv is not a valid CSV file.');
    expect(await checkLooseFile('csv', file('b.csv', bytes(97, 0, 98)))).toBe('b.csv is not a valid CSV file.');
  });

  it('refuses a name that is already in the list, case aside', async () => {
    expect(await checkLooseFile('csv', file('A.csv'), ['a.csv'])).toBe('A.csv was added twice.');
  });
});

describe('pickLooseFiles for csv', () => {
  const none = { files: [] as File[], zip: null as File | null };

  it('takes several csv files and adds to what is chosen', async () => {
    const first = await pickLooseFiles('csv', [file('a.csv'), file('b.csv')], none);
    expect(first.files.map((f) => f.name)).toEqual(['a.csv', 'b.csv']);
    const more = await pickLooseFiles('csv', [file('c.csv')], first);
    expect(more.files.map((f) => f.name)).toEqual(['a.csv', 'b.csv', 'c.csv']);
    expect(more.error).toBe('');
  });

  it('takes the good files and names the refused one', async () => {
    const r = await pickLooseFiles('csv', [file('a.csv'), file('x.txt')], none);
    expect(r.files.map((f) => f.name)).toEqual(['a.csv']);
    expect(r.error).toContain('x.txt is not a CSV file');
  });

  it('takes one zip at once', () => {
    const r = pickLooseZip('csv', [file('all.zip')], none);
    expect(r?.zip?.name).toBe('all.zip');
    expect(r?.error).toBe('');
  });

  it('refuses two zips, and a zip picked together with csv files', async () => {
    expect((await pickLooseFiles('csv', [file('a.zip'), file('b.zip')], none)).error).toBe('Choose only one .zip.');
    expect((await pickLooseFiles('csv', [file('a.zip'), file('a.csv')], none)).error).toBe('Choose either CSV files or one .zip, not both.');
  });

  it('lets csv files replace a chosen zip, and a zip replace chosen csv files', async () => {
    const withZip = { files: [], zip: file('a.zip') };
    const toCsv = await pickLooseFiles('csv', [file('b.csv')], withZip);
    expect(toCsv.error).toBe('');
    expect(toCsv.zip).toBeNull();
    expect(toCsv.files.map((f) => f.name)).toEqual(['b.csv']);

    const toZip = await pickLooseFiles('csv', [file('c.zip')], toCsv);
    expect(toZip.error).toBe('');
    expect(toZip.zip?.name).toBe('c.zip');
    expect(toZip.files).toEqual([]);
  });
});

describe('json files', () => {
  const json = (name: string, content: BlobPart = '[{"a":1}]') => new File([content], name);
  const none = { files: [] as File[], zip: null as File | null };

  it('accepts an array or an object, after a byte-order mark and spaces', async () => {
    expect(await checkLooseFile('json', json('a.json'))).toBe('');
    expect(await checkLooseFile('json', json('b.JSON', ' \n{"a":1}'))).toBe('');
    expect(await checkLooseFile('json', json('c.json', bytes(0xef, 0xbb, 0xbf, 0x5b, 0x5d)))).toBe('');
  });

  it('refuses a text that is not an array or an object, naming the file', async () => {
    expect(await checkLooseFile('json', json('w.json', 'hello'))).toBe('w.json is not a valid JSON file.');
    expect(await checkLooseFile('json', json('n.json', '12'))).toBe('n.json is not a valid JSON file.');
  });

  it('uses the words of JSON for the other refusals', async () => {
    expect(await checkLooseFile('json', json('a.csv'))).toBe('a.csv is not a JSON file. Only .json files or a .zip are supported.');
    expect(await checkLooseFile('json', json('e.json', ''))).toBe('e.json is empty.');
    expect(await checkLooseFile('json', json('.h.json'))).toBe('.h.json is not a valid JSON file name.');
    expect(await checkLooseFile('json', json('z.json', bytes(0x50, 0x4b, 3, 4)))).toBe('z.json is not a valid JSON file.');
    expect(await checkLooseFile('json', json('A.json'), ['a.json'])).toBe('A.json was added twice.');
  });

  it('refuses a .sbase.json file, which belongs to the Sereni Base import', async () => {
    expect(await checkLooseFile('json', json('x.sbase.json', '{"a":1}'))).toBe('x.sbase.json is a Sereni Base file: import it with the sbase format.');
  });

  it('takes several files, one zip, and refuses a mix or two zips with the words of JSON', async () => {
    expect((await pickLooseFiles('json', [json('a.json'), json('b.json')], none)).files.map((f) => f.name)).toEqual(['a.json', 'b.json']);
    expect(pickLooseZip('json', [json('all.zip')], none)?.zip?.name).toBe('all.zip');
    expect((await pickLooseFiles('json', [json('a.zip'), json('a.json')], none)).error).toBe('Choose either JSON files or one .zip, not both.');
    expect((await pickLooseFiles('json', [json('a.zip'), json('b.zip')], none)).error).toBe('Choose only one .zip.');
  });
});
