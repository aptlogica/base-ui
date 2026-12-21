import { describe, it, expect, vi } from 'vitest';
import { buildImportPreview, buildImportPreviewStreaming, STREAM_PREVIEW_ROWS, STREAM_SAMPLE_VALUES } from '../importPreviewBuilder';

const csv = (rows: string[][]) => rows.map((r) => r.join(',')).join('\n');
const fileOf = (text: string, name = 'a.csv') => new File([text], name, { type: 'text/csv' });

describe('buildImportPreviewStreaming', () => {
  it('gives the same columns and types as the Single preview for a small file', async () => {
    const text = csv([
      ['name', 'email', 'age', 'active'],
      ['Ana', 'ana@x.com', '31', 'true'],
      ['Raj', 'raj@x.com', '28', 'false'],
    ]);
    const single = await buildImportPreview(fileOf(text));
    const streamed = await buildImportPreviewStreaming(fileOf(text));
    expect(streamed.columns).toEqual(single.columns);
    expect(streamed.rows).toEqual(single.rows);
    expect(streamed.totalRows).toBe(single.totalRows);
  });

  it('keeps only the first rows of a big file, but counts them all', async () => {
    const rows = [['id', 'n']];
    for (let i = 1; i <= 5000; i += 1) rows.push([`row_${i}`, String(i)]);
    const preview = await buildImportPreviewStreaming(fileOf(csv(rows)));
    expect(preview.rows).toHaveLength(STREAM_PREVIEW_ROWS);
    expect(preview.totalRows).toBe(5000);
    expect(preview.columns.map((c) => c.label)).toEqual(['id', 'n']);
    expect(preview.columns[1].inferredFieldType).toBe('number');
  });

  it('counts the empty and repeated rows of the whole file, not only of the rows it holds', async () => {
    // 150 different rows, then 30 blank rows and 50 rows that repeat earlier ones, all after the first 100 rows
    const rows = [['id', 'n']];
    for (let i = 1; i <= 150; i += 1) rows.push([`row_${i}`, String(i)]);
    for (let i = 0; i < 30; i += 1) rows.push(['', ' ']);
    for (let i = 1; i <= 50; i += 1) rows.push([`row_${i}`, String(i)]);
    const preview = await buildImportPreviewStreaming(fileOf(csv(rows)));
    const cleaned = preview.cleaned!;
    expect(preview.totalRows).toBe(230);
    expect(preview.rows).toHaveLength(STREAM_PREVIEW_ROWS);
    expect(cleaned.plain.count).toBe(230);
    expect(cleaned.empty.count).toBe(200);
    // the 30 blank rows are one blank row and 29 repeats of it
    expect(cleaned.duplicates.count).toBe(151);
    expect(cleaned.both.count).toBe(150);
    expect(cleaned.both.rows).toHaveLength(STREAM_PREVIEW_ROWS);
  });

  it('keeps the first rows each cleaned view leaves, even when the first rows of the file are blank or repeated', async () => {
    const rows = [['id']];
    for (let i = 0; i < 120; i += 1) rows.push(['']);
    for (let i = 0; i < 120; i += 1) rows.push(['same']);
    for (let i = 1; i <= 5; i += 1) rows.push([`x${i}`]);
    const preview = await buildImportPreviewStreaming(fileOf(csv(rows)));
    const cleaned = preview.cleaned!;
    // the raw rows held are all blank, but the view without blank and repeated rows has what is really left
    expect(preview.rows.every((r) => Object.values(r).every((v) => v === ''))).toBe(true);
    expect(cleaned.both.rows.map((r) => Object.values(r)[0])).toEqual(['same', 'x1', 'x2', 'x3', 'x4', 'x5']);
    expect(cleaned.both.count).toBe(6);
  });

  it('guesses a type from the first values of the column only, as Single does', async () => {
    // numbers for as many rows as the guess looks at, and text after: the type is a number
    const rows = [['n']];
    for (let i = 0; i < STREAM_SAMPLE_VALUES; i += 1) rows.push([String(i + 1)]);
    for (let i = 0; i < 50; i += 1) rows.push(['text']);
    const preview = await buildImportPreviewStreaming(fileOf(csv(rows)));
    expect(preview.columns[0].inferredFieldType).toBe('number');
    expect(preview.totalRows).toBe(STREAM_SAMPLE_VALUES + 50);
  });

  it('takes the sample from rows past the first rows when a column is empty at first', async () => {
    const rows = [['a', 'b']];
    for (let i = 0; i < 300; i += 1) rows.push([String(i + 1), '']);
    for (let i = 0; i < STREAM_SAMPLE_VALUES; i += 1) rows.push(['1', `b${i}@x.com`]);
    const preview = await buildImportPreviewStreaming(fileOf(csv(rows)));
    expect(preview.columns[1].inferredFieldType).toBe('email');
  });

  it('reports the bytes read, ending with the size of the file', async () => {
    const rows = [['id']];
    for (let i = 1; i <= 100; i += 1) rows.push([String(i)]);
    const file = fileOf(csv(rows));
    const progress = vi.fn();
    await buildImportPreviewStreaming(file, { onProgress: progress });
    expect(progress).toHaveBeenCalled();
    expect(progress.mock.calls.at(-1)?.[0]).toBe(file.size);
  });

  it('stops with an AbortError when it is cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(buildImportPreviewStreaming(fileOf(csv([['id'], ['1']])), { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });
});
