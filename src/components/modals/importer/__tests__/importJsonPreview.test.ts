import { describe, it, expect } from 'vitest';
import { buildJsonPreview, jsonCellText, jsonTableName, readJsonPreview } from '../importJsonPreview';

describe('jsonTableName', () => {
  it('is the file name without its extension, as the server names the table', () => {
    expect(jsonTableName('students.json')).toBe('students');
    expect(jsonTableName('My Data.JSON')).toBe('My Data');
    expect(jsonTableName('folder\\a.b.json')).toBe('a.b');
  });
});

describe('jsonCellText', () => {
  it('reads a value as the import does', () => {
    expect(jsonCellText('x')).toBe('x');
    expect(jsonCellText(12.5)).toBe('12.5');
    expect(jsonCellText(true)).toBe('true');
    expect(jsonCellText(null)).toBe('');
    expect(jsonCellText(['a', 'b', null, ''])).toBe('a,b');
    expect(jsonCellText(['attachments/a.png', 'attachments/b.png'])).toBe('attachments/a.png|attachments/b.png');
    expect(jsonCellText(['attachments/a.png', 'b'])).toBe('attachments/a.png,b');
  });

  it('writes an object as compact JSON with its keys in alphabetical order', () => {
    expect(jsonCellText({ b: 1, a: { d: 1, c: [2] } })).toBe('{"a":{"c":[2],"d":1},"b":1}');
  });
});

describe('buildJsonPreview', () => {
  it('makes a table of an array of rows: the columns in order of first appearance, a missing key an empty cell', () => {
    const p = buildJsonPreview('[{"name":"Ana","age":31},{"name":"Bob","city":"Pune"}]', 'students.json');
    expect(p.columns.map((c) => c.label)).toEqual(['name', 'age', 'city']);
    expect(p.totalRows).toBe(2);
    expect(p.rows[1]).toMatchObject({ name: 'Bob', age: '', city: 'Pune' });
  });

  it('makes a table of one row of one object', () => {
    const p = buildJsonPreview('{"title":"Maths","room":"A1"}', 'classes.json');
    expect(p.totalRows).toBe(1);
    expect(p.columns.map((c) => c.label)).toEqual(['title', 'room']);
  });

  it('does not open an envelope: { "data": [...] } is one row with a column data', () => {
    const p = buildJsonPreview('{"data":[{"a":1}]}', 'x.json');
    expect(p.columns.map((c) => c.label)).toEqual(['data']);
    expect(p.totalRows).toBe(1);
  });

  it('keeps an object as one column of JSON text', () => {
    const p = buildJsonPreview('[{"id":1,"address":{"city":"Pune"}}]', 'x.json');
    expect(p.columns.map((c) => c.label)).toEqual(['id', 'address']);
    expect(p.rows[0].address).toBe('{"city":"Pune"}');
  });

  it('counts the empty and the repeated rows over the whole file', () => {
    const rows = [{ a: 'x' }, { a: 'x' }, { a: '' }, { a: ' ' }];
    const p = buildJsonPreview(JSON.stringify(rows), 'x.json');
    expect(p.cleaned?.plain.count).toBe(4);
    expect(p.cleaned?.empty.count).toBe(2);
    expect(p.cleaned?.duplicates.count).toBe(2);
    expect(p.cleaned?.both.count).toBe(1);
  });

  it('names a column with an empty key like the import', () => {
    expect(buildJsonPreview('[{"":"a","b":"c"}]', 'x.json').columns.map((c) => c.label)).toEqual(['Column 1', 'b']);
  });

  it('refuses a file in the words of the server', () => {
    expect(() => buildJsonPreview('[{"a":1},', 'bad.json')).toThrow('bad.json is not valid JSON');
    expect(() => buildJsonPreview('12', 'n.json')).toThrow('n.json must be an array of objects or one object');
    expect(() => buildJsonPreview('"x"', 'n.json')).toThrow('n.json must be an array of objects or one object');
    expect(() => buildJsonPreview('[{"a":1},5]', 'r.json')).toThrow('row 2 of r.json must be an object');
    expect(() => buildJsonPreview('{}', 'e.json')).toThrow('e.json is empty: it has no rows');
    expect(() => buildJsonPreview('[]', 'e.json')).toThrow('e.json has no columns to review');
  });

  it('skips a byte-order mark', () => {
    expect(buildJsonPreview('\uFEFF[{"a":1}]', 'x.json').totalRows).toBe(1);
  });
});

describe('readJsonPreview', () => {
  it('reads a file', async () => {
    const p = await readJsonPreview(new File(['[{"a":1}]'], 'a.json'));
    expect(p.totalRows).toBe(1);
  });

  it('stops when it is cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(readJsonPreview(new File(['[{"a":1}]'], 'a.json'), { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });
});
