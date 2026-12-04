// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { describe, it, expect } from 'vitest';
import shared from './sbase_selection.json';
import type { OpenedSbase, SbaseDoc } from '../sbaseFile';
import { initialSelection, resolveSelection, selectionFromConfig } from '../sbaseSelection';
import { buildSbaseTablePreview, summarizeSbase, SBASE_PREVIEW_ROWS, type SbaseImportOptions } from '../sbasePreview';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const options: SbaseImportOptions = { includeData: true, includeAttachments: true, includeAutomations: false };
const openedOf = (doc: SbaseDoc, zipNames: Set<string> | null = new Set()): OpenedSbase => ({ doc, zipNames });
const summaryOf = (opened: OpenedSbase, config = { tables: {} } as Parameters<typeof selectionFromConfig>[1], opts = options) =>
  summarizeSbase(opened, selectionFromConfig(opened.doc, config), resolveSelection(opened.doc, selectionFromConfig(opened.doc, config)), opts);

describe('summarizeSbase', () => {
  const doc = shared.file as unknown as SbaseDoc;

  it('counts the tables, fields, views and rows of the file', () => {
    expect(summaryOf(openedOf(doc))).toMatchObject({ tables: 2, fields: 8, views: 1, rows: 7, problems: [] });
  });

  it('counts only what is imported, and has no rows when data is off', () => {
    const s = summaryOf(openedOf(doc), { tables: { t_orders: { fields: { f_notes: { include: false } } } } });
    expect(s).toMatchObject({ tables: 2, fields: 7, rows: 7 });
    expect(summaryOf(openedOf(doc), { tables: {} }, { ...options, includeData: false }).rows).toBe(0);
  });

  it('leaves out a table whose primary key column is unticked, and lists it with the reason', () => {
    const config = { tables: { t_customers: { fields: { f_name: { include: false } } } } };
    const s = summaryOf(openedOf(doc), config);
    expect(s).toMatchObject({ tables: 1, problems: [] });
    expect(s.warnings.join(' | ')).toContain('The table "Customers" will not be imported because its primary key column "Name" is not being imported');
    const resolved = resolveSelection(doc, selectionFromConfig(doc, config));
    expect(resolved.tableIncluded.t_customers).toBe(false);
    // the list still shows what the user ticked, so the key can be ticked again
    expect(resolved.fieldShown.f_email).toBe(true);
    expect(resolved.fieldShown.f_name).toBe(false);
  });

  it('counts the rows after the cleaning switches', () => {
    const s = summaryOf(openedOf(doc), { tables: { t_customers: { settings: { remove_duplicate_records: true, trim_extra_spaces: false, remove_empty_rows: true } } } });
    expect(s.rows).toBe(1 + 4); // Customers: the repeated row and the empty row go
    expect(s.warnings.join(' ')).not.toContain('cleaning options');
  });

  it('finds a reference to a key that is not in the file, and a file missing from the zip', () => {
    const broken = clone(doc);
    (broken.schema.tables[1].fields[2].meta as Record<string, unknown>).lookup_column_id = '@f_nowhere';
    expect(summaryOf(openedOf(broken)).problems.join(' ')).toContain('@f_nowhere');

    const withFile = clone(doc);
    withFile.data!.attachments = [{ ref: 'a1', path: 'attachments/a1.png' }];
    expect(summaryOf(openedOf(withFile, new Set())).problems).toContain('attachments/a1.png is not in the zip.');
    expect(summaryOf(openedOf(withFile, new Set(['attachments/a1.png']))).problems).toEqual([]);
    expect(summaryOf(openedOf(withFile, new Set())).attachments).toBe(1);
    // with attachments off the files are not needed
    expect(summaryOf(openedOf(withFile, new Set()), { tables: {} }, { ...options, includeAttachments: false }).problems).toEqual([]);
  });

  it('warns that a plain .sbase.json imports no attachment files, and that automations are off', () => {
    const d = clone(doc);
    d.data!.attachments = [{ ref: 'a1', path: 'attachments/a1.png' }];
    d.schema.tables[1].triggers = [{ title: 't', context: 'x' }];
    const s = summaryOf(openedOf(d, null));
    expect(s.warnings.join(' ')).toContain('not a zip');
    expect(s.warnings.join(' ')).toContain('1 trigger(s)');
    expect(summaryOf(openedOf(d, null), { tables: {} }, { ...options, includeAutomations: true }).warnings.join(' ')).not.toContain('trigger(s)');
  });
});

describe('buildSbaseTablePreview', () => {
  it('shows the first 100 rows with the total, and leaves out the fields that are not imported', () => {
    const d = clone(shared.file as unknown as SbaseDoc);
    d.data!.tables!.t_orders.rows = Array.from({ length: 150 }, (_, i) => ({ _rid: `r${i}`, values: { f_title: `T${i}`, f_total: i, f_notes: ['a', 'b'] } }));
    d.data!.row_counts!.t_orders = 150;
    const opened = openedOf(d);
    const sel = selectionFromConfig(d, { tables: { t_orders: { fields: { f_notes: { include: false } } } } });
    const resolved = resolveSelection(d, sel);
    const { preview, mappings } = buildSbaseTablePreview(opened, d.schema.tables[1], sel, resolved, true);
    expect(preview.rows).toHaveLength(SBASE_PREVIEW_ROWS);
    expect(preview.totalRows).toBe(150);
    expect(preview.rows[3]).toMatchObject({ f_title: 'T3', f_total: '3', f_notes: 'a, b' });
    expect(mappings.f_notes.include).toBe(false);
    expect(mappings.f_title.include).toBe(true);
    expect(preview.columns.map((c) => c.key)).not.toContain('f_orders');
  });

  it('shows the rows as they will be imported: trimmed, without empty and repeated rows', () => {
    const d = shared.file as unknown as SbaseDoc;
    const sel = selectionFromConfig(d, { tables: { t_orders: { settings: { remove_duplicate_records: true, trim_extra_spaces: true, remove_empty_rows: true } } } });
    const { preview } = buildSbaseTablePreview(openedOf(d), d.schema.tables[1], sel, resolveSelection(d, sel), true);
    expect(preview.rows.map((r) => r.f_title)).toEqual(['A-1', 'B-1']);
    expect(preview.cleaned!.plain.count).toBe(2);
    expect(preview.totalRows).toBe(4); // the file has 4
  });

  it('has no rows when data is off, and shows a new title', () => {
    const d = shared.file as unknown as SbaseDoc;
    const sel = initialSelection(d);
    sel.tables.t_orders.fields.f_title.title = 'Name';
    const { preview, mappings } = buildSbaseTablePreview(openedOf(d), d.schema.tables[1], sel, resolveSelection(d, sel), false);
    expect(preview.rows).toEqual([]);
    expect(preview.totalRows).toBe(0);
    expect(mappings.f_title.sourceName).toBe('Name');
  });
});
