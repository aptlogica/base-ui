import { describe, it, expect } from 'vitest';
import { buildImportColumns, buildImportPayload, buildFieldMeta, normalizeDefaultValue } from '../importPayload';
import type { ImportColumnMapping, ImportPreview } from '../ImportTypes';

const preview: ImportPreview = {
  columns: [
    { key: 'id', label: 'id' },
    { key: 'qty', label: 'qty' },
    { key: 'ok', label: 'ok' },
  ],
  rows: [],
};

const mappings: Record<string, ImportColumnMapping> = {
  id: { sourceName: 'id', include: true, fieldType: 'text', defaultValue: '' },
  qty: { sourceName: 'Quantity', include: true, fieldType: 'number', defaultValue: '0' },
  ok: { sourceName: 'ok', include: false, fieldType: 'boolean', defaultValue: 'false' },
};

describe('buildImportColumns', () => {
  it('lists only the columns that are included, with their title, type and settings', () => {
    const columns = buildImportColumns(preview, mappings);
    expect(columns.map((c) => c.column_name)).toEqual(['id', 'qty']);
    expect(columns[0].title).toBe('id (1)'); // a system column title is made different
    expect(columns[1]).toMatchObject({ column_name: 'qty', title: 'Quantity', uidt: 'number' });
    expect(columns[1].meta).toMatchObject({ defaultValue: '0' });
  });

  it('a type that is not one of the import types becomes text', () => {
    const columns = buildImportColumns(preview, { ...mappings, qty: { ...mappings.qty, fieldType: 'select' } });
    expect(columns[1].uidt).toBe('text');
  });

  it('is empty without a preview', () => {
    expect(buildImportColumns(null, mappings)).toEqual([]);
  });
});

describe('buildImportPayload', () => {
  it('is the cleaning switches and the included columns (what the Single import sends)', () => {
    const payload = buildImportPayload(preview, mappings, { removeDuplicateRecords: true, trimExtraSpaces: false, removeEmptyRows: true });
    expect(payload.settings).toEqual({ remove_duplicate_records: true, trim_extra_spaces: false, remove_empty_rows: true });
    expect(payload.columns).toEqual(buildImportColumns(preview, mappings));
  });
});

describe('default values and settings of a field', () => {
  it('a checkbox default is true or false, and a rating default is 0 to 5', () => {
    expect(normalizeDefaultValue('boolean', 'yes')).toBe('true');
    expect(normalizeDefaultValue('boolean', 'no')).toBe('false');
    expect(normalizeDefaultValue('rating', '9')).toBe('5');
    // nothing typed (or a rating that is not a number) is no default
    expect(normalizeDefaultValue('rating', 'x')).toBe('');
    expect(normalizeDefaultValue('boolean', '')).toBe('');
    expect(normalizeDefaultValue('number', '')).toBe('');
    expect(normalizeDefaultValue('text', 'abc')).toBe('abc');
  });

  it('the settings carry the default value', () => {
    expect(buildFieldMeta('boolean', 'true')).toMatchObject({ defaultValue: true });
    expect(buildFieldMeta('rating', '3')).toMatchObject({ ratingDefault: 3, defaultValue: 3 });
    expect(buildFieldMeta('text', 'abc')).toMatchObject({ defaultValue: 'abc' });
    expect(buildFieldMeta('text', '')).not.toHaveProperty('defaultValue');
    expect(buildFieldMeta('boolean', '')).not.toHaveProperty('defaultValue');
    expect(buildFieldMeta('rating', '')).not.toHaveProperty('ratingDefault');
  });
});
