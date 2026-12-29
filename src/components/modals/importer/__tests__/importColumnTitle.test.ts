import { describe, it, expect } from 'vitest';
import {
  MAX_COLUMN_TITLE_LENGTH,
  MAX_TABLE_TITLE_LENGTH,
  findColumnTitleProblem,
  validateColumnTitle,
  validateTableTitle,
} from '../importColumnTitle';

describe('validateTableTitle', () => {
  it('accepts a normal title', () => expect(validateTableTitle('Orders')).toBe(''));
  it('requires a title', () => expect(validateTableTitle('   ')).toBe('Table title is required'));
  it('refuses a title over the limit', () => {
    expect(validateTableTitle('a'.repeat(MAX_TABLE_TITLE_LENGTH + 1))).toBe(`Too long: max ${MAX_TABLE_TITLE_LENGTH} characters`);
    expect(validateTableTitle('a'.repeat(MAX_TABLE_TITLE_LENGTH))).toBe('');
  });
});

describe('validateColumnTitle', () => {
  it('accepts a normal title', () => expect(validateColumnTitle('Name')).toBe(''));
  it('requires a title', () => expect(validateColumnTitle('')).toBe('Column title is required'));
  it('refuses a title over the limit', () => {
    expect(validateColumnTitle('a'.repeat(MAX_COLUMN_TITLE_LENGTH + 1))).toBe(`Too long: max ${MAX_COLUMN_TITLE_LENGTH} characters`);
  });
});

describe('findColumnTitleProblem', () => {
  const col = (key: string, label: string) => ({ key, label, sampleValue: '', inferredFieldType: 'text', inferredDefaultValue: '' });
  const preview = { columns: [col('a', 'A'), col('b', 'B')], rows: [], totalRows: 0 } as any;
  const mapping = (sourceName: string, include = true) => ({ sourceName, include, fieldType: 'text', defaultValue: '' }) as any;

  it('is empty without a preview or when every title is fine', () => {
    expect(findColumnTitleProblem(null, {})).toBe('');
    expect(findColumnTitleProblem(undefined, {})).toBe('');
    expect(findColumnTitleProblem(preview, {})).toBe('');
  });

  it('names the first column with a bad title', () => {
    expect(findColumnTitleProblem(preview, { a: mapping('ok'), b: mapping('  ') })).toBe('Column title is required (column "B")');
  });

  it('skips columns that are left out', () => {
    expect(findColumnTitleProblem(preview, { a: mapping('', false), b: mapping('fine') })).toBe('');
  });

  it('checks the column label when it has no mapping', () => {
    const p = { columns: [col('x', '')], rows: [], totalRows: 0 } as any;
    expect(findColumnTitleProblem(p, {})).toBe('Column title is required (column "")');
  });
});
