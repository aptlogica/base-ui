import { describe, it, expect } from 'vitest';
import { buildSheetPreview, excelCellText, formatExcelDate } from '../importExcelPreview';

describe('excelCellText', () => {
  it('reads a cell as the text the import reads', () => {
    expect(excelCellText(null)).toBe('');
    expect(excelCellText(undefined)).toBe('');
    expect(excelCellText('  Ana ')).toBe('Ana');
    expect(excelCellText('12.50')).toBe('12.50');
    expect(excelCellText(7)).toBe('7');
    expect(excelCellText(true)).toBe('TRUE');
    expect(excelCellText(false)).toBe('FALSE');
  });

  it('shows a date as an ISO date, with the time only when the cell has one', () => {
    expect(formatExcelDate(new Date('2024-01-31T00:00:00.000Z'))).toBe('2024-01-31');
    expect(formatExcelDate(new Date('2024-01-31T14:30:05.000Z'))).toBe('2024-01-31 14:30:05');
    expect(excelCellText(new Date('2024-03-01T00:00:00.000Z'))).toBe('2024-03-01');
    // a time stored as a fraction of a day can come back a millisecond short
    expect(formatExcelDate(new Date('2023-05-02T14:29:59.999Z'))).toBe('2023-05-02 14:30:00');
    expect(formatExcelDate(new Date('2024-01-30T23:59:59.999Z'))).toBe('2024-01-31');
    expect(formatExcelDate(new Date('nope'))).toBe('');
  });
});

describe('buildSheetPreview', () => {
  const sheet = [
    ['name', 'age', 'joined'],
    ['Ana', '31', new Date('2024-01-31T00:00:00.000Z')],
    ['Bob', '28', new Date('2023-05-02T00:00:00.000Z')],
  ];

  it('makes the columns, the rows and the count of a sheet, the first row being the titles', () => {
    const preview = buildSheetPreview(sheet)!;
    expect(preview.columns.map((c) => c.label)).toEqual(['name', 'age', 'joined']);
    expect(preview.totalRows).toBe(2);
    expect(preview.rows[0]).toMatchObject({ name: 'Ana', age: '31', joined: '2024-01-31' });
    expect(preview.columns[1].inferredFieldType).toBe('number');
  });

  it('names a column with no title like the import does, and takes the widest row', () => {
    const preview = buildSheetPreview([['a', ''], ['1', '2', '3']])!;
    expect(preview.columns.map((c) => c.label)).toEqual(['a', 'Column 2', 'Column 3']);
  });

  it('leaves out a sheet with no cell with a value, as the import does', () => {
    expect(buildSheetPreview([[], ['', null], [' ']])).toBeNull();
    expect(buildSheetPreview([])).toBeNull();
  });

  it('keeps only the first rows of a long sheet but counts them all, and counts blank and repeated rows over every row', () => {
    const rows: unknown[][] = [['id', 'n']];
    for (let i = 1; i <= 150; i += 1) rows.push([`row_${i}`, String(i)]);
    for (let i = 0; i < 30; i += 1) rows.push(['', '']);
    for (let i = 1; i <= 50; i += 1) rows.push([`row_${i}`, String(i)]);
    const preview = buildSheetPreview(rows)!;
    expect(preview.rows).toHaveLength(100);
    expect(preview.totalRows).toBe(230);
    expect(preview.cleaned!.empty.count).toBe(200);
    expect(preview.cleaned!.both.count).toBe(150);
  });
});
