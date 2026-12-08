import { describe, expect, it } from 'vitest';
import types from './sbase_field_types.json';
import shared from './sbase_selection.json';
import type { SbaseDoc } from '../sbaseFile';
import { fieldTypeChoices, makeCellConverter, resolveMisfits, resolveTypeChanges, convertCell } from '../sbaseFieldType';
import { initialSelection, resolveSelection, selectionFromConfig, selectionToConfig } from '../sbaseSelection';

// sbase_field_types.json is the same file as tests/services/transfer/testdata/sbase_field_types.json of the server: its cases
// are the cases of the Go tests, and the review must give the same result.
describe('a value is written for the new type as the server writes it', () => {
  for (const c of types.cases as Array<{ name: string; to: string; value: unknown; want?: unknown; error?: string }>) {
    it(c.name, () => {
      const r = convertCell(c.to, c.value);
      if (c.error) {
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error).toContain(c.error);
      } else {
        expect(r).toEqual({ ok: true, value: c.want });
      }
    });
  }
});

const doc = shared.file as unknown as SbaseDoc;

describe('the type of a field in the review', () => {
  it('offers the type of the file first, then the types of the other reviews', () => {
    expect(fieldTypeChoices('links')[0]).toBe('links');
    expect(fieldTypeChoices('links')).toHaveLength(17);
    const choices = fieldTypeChoices('number');
    expect(choices[0]).toBe('number');
    expect(choices.filter((t) => t === 'number')).toHaveLength(1);
    expect(choices).toHaveLength(16);
  });

  it('changes nothing until it is changed, and sends only what differs', () => {
    const sel = initialSelection(doc);
    const resolved = resolveSelection(doc, sel);
    expect(resolveTypeChanges(doc, sel, resolved).newType).toEqual({});
    expect(selectionToConfig(doc, sel)).toBeNull();

    sel.tables.t_orders.fields.f_total.uidt = 'text';
    sel.tables.t_orders.fields.f_notes.defaultValue = 'none';
    expect(selectionToConfig(doc, sel)).toEqual({ tables: { t_orders: { fields: { f_total: { uidt: 'text' }, f_notes: { default_value: 'none' } } } }, skip_failed_rows: true });
    // the skip switch is sent when a type changed
    expect(selectionToConfig(doc, sel)?.skip_failed_rows).toBe(true);
    // a type with no default does not send one
    sel.tables.t_orders.fields.f_notes.defaultValue = '';
    sel.tables.t_orders.fields.f_title.uidt = 'text';
    expect(JSON.stringify(selectionToConfig(doc, sel))).not.toContain('default_value');
  });

  it('reads a config back, and refuses a type that is not offered', () => {
    const sel = selectionFromConfig(doc, { tables: { t_orders: { fields: { f_total: { uidt: 'currency', default_value: '5' } } } } });
    expect(sel.tables.t_orders.fields.f_total).toMatchObject({ uidt: 'currency', defaultValue: '5' });
    expect(() => selectionFromConfig(doc, { tables: { t_orders: { fields: { f_total: { uidt: 'select' } } } } })).toThrow('cannot become');
    // the type of the file is always allowed
    expect(() => selectionFromConfig(doc, { tables: { t_orders: { fields: { f_total: { uidt: 'number' } } } } })).not.toThrow();
  });

  it('turns a link that changes into text with its other end and the lookups through it', () => {
    const sel = initialSelection(doc);
    sel.tables.t_orders.fields.f_customer.uidt = 'text';
    const changes = resolveTypeChanges(doc, sel, resolveSelection(doc, sel));
    expect(changes.newType).toEqual({ f_customer: 'text', f_orders: 'longText', f_cust_email: 'longText' });
    expect(changes.notes.join(' | ')).toContain('will become text');
    // a change of type alone is not a warning
    expect(changes.notes.join(' | ')).not.toContain('changes type from');
  });

  it('counts the values that do not fit, over all the rows', () => {
    const sel = initialSelection(doc);
    sel.tables.t_orders.fields.f_title.uidt = 'number';
    const resolved = resolveSelection(doc, sel);
    const { newType } = resolveTypeChanges(doc, sel, resolved);
    const { byField, rows } = resolveMisfits(doc, resolved, newType);
    // "A-1", "  A-1 " and "B-1" are not numbers; the empty title is an empty cell
    expect(byField.f_title.count).toBe(3);
    expect(rows).toBe(3);
    expect(byField.f_title.examples[0]).toContain('A-1');
  });

  it('shows a link as what its rows show', () => {
    const convert = makeCellConverter(doc, { f_customer: 'text' });
    const orders = doc.schema.tables.find((t) => t.key === 't_orders')!;
    const field = orders.fields.find((f) => f.key === 'f_customer')!;
    const row = doc.data!.tables!.t_orders.rows.find((r) => r._rid === 'r2')!;
    expect(convert(row.values, field)).toEqual({ ok: true, value: 'Ana' });
  });
});

describe('a view and a change of type', () => {
  const notesFor = (fieldKey: string, uidt: string) => {
    const sel = initialSelection(doc);
    sel.tables.t_orders.fields[fieldKey].uidt = uidt;
    return resolveTypeChanges(doc, sel, resolveSelection(doc, sel)).notes;
  };

  it('keeps a view that filters on a column whose type changed inside its family', () => {
    expect(notesFor('f_total', 'decimal').join('|')).not.toContain('Big orders');
  });

  it('leaves out a view that filters on a column whose type changed to another family, and says which column and types', () => {
    expect(notesFor('f_total', 'text')).toContain(
      'The view "Big orders" in table "Orders" will not be imported because it uses the column "Total", whose type changed from Number to Single line text.',
    );
  });

  it('keeps a view when the column is only in its layout', () => {
    expect(notesFor('f_notes', 'number').join('|')).not.toContain('Big orders');
  });
});
