import { describe, expect, it } from 'vitest';
import shared from './sbase_selection.json';
import { initialSelection, resolveSelection, selectionFromConfig, selectionToConfig, type SbaseImportConfig } from '../sbaseSelection';
import type { SbaseDoc } from '../sbaseFile';
import { cleanSbaseRows } from '../sbaseClean';

// sbase_selection.json is the same file as tests/services/transfer/testdata/sbase_selection.json of the server: its cases are
// the cases of the Go tests of ApplySelection, and the review must give the same result.
const doc = shared.file as unknown as SbaseDoc;
type Case = {
  name: string;
  config: SbaseImportConfig;
  tables?: Record<string, string[]>;
  rows?: Record<string, number>;
  rowValues?: Record<string, string[]>;
  titles?: Record<string, string>;
  views?: Record<string, Record<string, string[]>>;
  noViews?: string[];
  cells?: Record<string, unknown>;
  notes?: string[];
  error?: string;
};

const refsOf = (list: unknown): string[] =>
  ((list as Array<Record<string, string>>) ?? []).flatMap((item) => [item.id, item.column].filter(Boolean));

describe('the review follows the same rules as the server', () => {
  for (const c of shared.cases as unknown as Case[]) {
    it(c.name, () => {
      let sel;
      try {
        sel = selectionFromConfig(doc, c.config);
      } catch (e: any) {
        expect(c.error, `unexpected error: ${e.message}`).toBeTruthy();
        expect(e.message.toLowerCase()).toContain(c.error!.toLowerCase());
        return;
      }
      const resolved = resolveSelection(doc, sel);
      if (c.error) {
        expect(resolved.problems.join(' | ').toLowerCase()).toContain(c.error.toLowerCase());
        return;
      }
      expect(resolved.problems).toEqual([]);

      const fieldsOf: Record<string, string[]> = {};
      for (const t of doc.schema.tables) {
        if (!resolved.tableIncluded[t.key]) continue;
        fieldsOf[t.key] = t.fields.filter((f) => resolved.fieldIncluded[f.key]).map((f) => f.key);
        for (const v of t.views ?? []) {
          if (c.noViews?.includes(v.key)) expect(v.key in resolved.viewMeta).toBe(false);
          for (const [list, want] of Object.entries(c.views?.[v.key] ?? {})) expect(refsOf(resolved.viewMeta[v.key]?.[list])).toEqual(want);
        }
      }
      if (c.tables) expect(fieldsOf).toEqual(c.tables);
      // the rows after the switches of each table (the same cleaning as the server)
      const cleanedOf = (key: string) => {
        const table = doc.schema.tables.find((t) => t.key === key)!;
        const fields = table.fields.filter((f) => !f.system && resolved.fieldIncluded[f.key]).map((f) => f.key);
        return cleanSbaseRows(doc.data!.tables![key].rows, fields, sel.tables[key].settings).rows;
      };
      for (const [key, n] of Object.entries(c.rows ?? {})) {
        expect(resolved.tableIncluded[key]).toBe(true);
        expect(cleanedOf(key).length).toBe(n);
      }
      // a cell of a text field (the links of a repeated row are moved by the server only)
      for (const [path, want] of Object.entries(c.cells ?? {})) {
        const [tkey, rid, fkey] = path.split('.');
        if (fkey === 'f_customer') continue;
        expect(cleanedOf(tkey).find((r) => r._rid === rid)?.values[fkey]).toEqual(want);
      }
      for (const [key, want] of Object.entries(c.rowValues ?? {})) {
        const have = Object.keys(doc.data!.tables![key].rows[0].values).filter((k) => resolved.fieldIncluded[k]);
        expect(have.sort()).toEqual([...want].sort());
      }
      for (const [key, title] of Object.entries(c.titles ?? {})) {
        const t = sel.tables[key];
        expect(t ? t.title : Object.values(sel.tables).map((x) => x.fields[key]?.title).find(Boolean)).toBe(title);
      }
      for (const want of c.notes ?? []) expect(resolved.notes.join(' | ')).toContain(want);
    });
  }
});

describe('the cleaning switches', () => {
  it('are sent for a table when one is on, and read back', () => {
    const config: SbaseImportConfig = { tables: { t_orders: { settings: { remove_duplicate_records: true, trim_extra_spaces: false, remove_empty_rows: true } } } };
    expect(selectionToConfig(doc, selectionFromConfig(doc, config))).toEqual(config);
  });

  it('are not sent while all are off, or for a table that is left out', () => {
    const sel = initialSelection(doc);
    expect(selectionToConfig(doc, sel)).toBeNull();
    sel.tables.t_customers.settings = { removeDuplicateRecords: true, trimExtraSpaces: true, removeEmptyRows: true };
    sel.tables.t_customers.include = false;
    expect(selectionToConfig(doc, sel)).toEqual({ tables: { t_customers: { include: false } } });
  });
});

describe('the settings sent to the server', () => {
  it('are null while nothing is changed', () => {
    expect(selectionToConfig(doc, initialSelection(doc))).toBeNull();
  });

  it('name only what the user left out or renamed, and read back as the same selection', () => {
    const config: SbaseImportConfig = {
      tables: { t_orders: { title: 'Orders 2026', fields: { f_notes: { include: false }, f_title: { title: 'Name' } } }, t_customers: { include: false } },
    };
    const sel = selectionFromConfig(doc, config);
    expect(selectionToConfig(doc, sel)).toEqual(config);
  });

  it('do not name the fields of a table that is left out', () => {
    const sel = selectionFromConfig(doc, { tables: { t_customers: { include: false } } });
    expect(selectionToConfig(doc, sel)).toEqual({ tables: { t_customers: { include: false } } });
  });
});

describe('the problems the review finds', () => {
  it('refuses two tables with one title, and two fields with one title', () => {
    const sel = initialSelection(doc);
    sel.tables.t_customers.title = 'orders';
    expect(resolveSelection(doc, sel).problems.join(' ')).toContain('Two tables are called');
    const sel2 = initialSelection(doc);
    sel2.tables.t_orders.fields.f_notes.title = 'title';
    expect(resolveSelection(doc, sel2).problems.join(' ')).toContain('two fields called');
  });

  it('counts what is imported', () => {
    const sel = selectionFromConfig(doc, { tables: { t_orders: { fields: { f_notes: { include: false } } } } });
    const { counts } = resolveSelection(doc, sel);
    expect(counts).toMatchObject({ tables: 2, fields: 7, views: 1 });
  });
});
