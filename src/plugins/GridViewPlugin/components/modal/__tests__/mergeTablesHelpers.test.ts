import { describe, it, expect } from 'vitest';
import {
  buildMergeParams, collectMergeErrors, compatible, resolveMap, toMergeColumns, INTO_NEW,
  type MergeColumn, type MergeInput,
} from '../mergeTablesHelpers';

const col = (id: string, title: string, uidt = 'text'): MergeColumn => ({ id, title, uidt, options: [] });

describe('merge tables helpers', () => {
  it('keeps only the fields that can be merged, in table order', () => {
    const out = toMergeColumns([
      { id: 'b', title: 'B', uidt: 'number', order_index: 2 },
      { id: 'a', title: 'A', uidt: 'text', order_index: 1 },
      { id: 'l', title: 'L', uidt: 'links', order_index: 3 },
      { id: 'f', title: 'F', uidt: 'formula', order_index: 4 },
      { id: 's', title: 'S', uidt: 'text', system: true, order_index: 0 },
    ]);
    expect(out.map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('lets text go into long text but not into a number', () => {
    expect(compatible('text', 'longText')).toBe(true);
    expect(compatible('text', 'number')).toBe(false);
  });

  it('maps by name and type, each base field once, the rest as new columns', () => {
    const base = [col('b1', 'Name'), col('b2', 'Age', 'number')];
    const inc = [col('i1', 'name'), col('i2', 'NAME'), col('i3', 'Age', 'text')];
    expect(resolveMap(inc, base)).toEqual({ i1: 'b1', i2: 'new', i3: 'new' });
    expect(resolveMap(inc, base, { i2: 'b1', i1: 'skip' })).toEqual({ i2: 'b1', i1: 'skip', i3: 'new' });
  });

  const input = (over: Partial<MergeInput> = {}): MergeInput => ({
    kind: 'rows',
    tables: [
      { id: 'a', title: 'A', columns: [col('a1', 'Name')] },
      { id: 'b', title: 'B', columns: [col('b1', 'Name'), col('b2', 'Phone')] },
    ],
    thisId: 'a', target: INTO_NEW, title: ' C ', choices: {}, maps: { b: { b1: 'a1', b2: 'new' } }, match: { mode: 'position' }, unmatched: 'keep', deleteData: false,
    ...over,
  });

  it('builds the rows request, with a filter and picked columns only when set', () => {
    const params = buildMergeParams(input({ choices: { b: { columnIds: ['b1'], conditions: [{ column: 'b1', operator: 'is equal', value: ' x ' }] } } }));
    expect(params).toEqual({
      kind: 'rows', delete_data: false, new_table_title: 'C',
      tables: [{ table_id: 'a' }, { table_id: 'b', filter: { conditions: [{ column: 'b1', operator: 'is equal', value: 'x' }] }, column_ids: ['b1'], column_map: { b1: 'a1', b2: 'new' } }],
    });
  });

  it('into an existing table only the other tables carry settings', () => {
    const params = buildMergeParams(input({ target: 'a', choices: { a: { columnIds: ['a1'], conditions: [] } } }));
    expect(params.target_table_id).toBe('a');
    expect(params.new_table_title).toBeUndefined();
    expect(params.tables[0]).toEqual({ table_id: 'a' });
  });

  it('asks for a name, a table and a column before the server is asked', () => {
    expect(collectMergeErrors(input({ title: '' }), false, [], null)).toEqual(['Enter a name for the new table.']);
    expect(collectMergeErrors(input({ tables: input().tables.slice(0, 1) }), false, [], null)).toEqual(['Choose a table to merge with.']);
    const cols = input({
      kind: 'columns',
      tables: [{ id: 'a', title: 'A', columns: [col('a1', 'Name')] }, { id: 'b', title: 'B', columns: [col('b2', 'Phone')] }],
      choices: { b: { conditions: [], columnIds: [] } },
    });
    expect(collectMergeErrors(cols, false, [], null)[0]).toMatch(/Choose at least one column of “B”/);
  });


  it('sends the match columns only for a column to column merge, and asks for both', () => {
    const cols = input({ kind: 'columns', tables: [{ id: 'a', title: 'A', columns: [col('a1', 'Id', 'number')] }, { id: 'b', title: 'B', columns: [col('b1', 'Ref', 'number'), col('b2', 'Phone')] }] });
    expect(buildMergeParams(cols).match).toBeUndefined();
    const byColumn = { ...cols, match: { mode: 'column' as const, base_column_id: 'a1', column_id: 'b1' }, unmatched: 'all' as const };
    expect(buildMergeParams(byColumn).match).toEqual({ mode: 'column', base_column_id: 'a1', column_id: 'b1' });
    expect(buildMergeParams(byColumn).unmatched).toBe('all');
    expect(collectMergeErrors({ ...cols, match: { mode: 'column', base_column_id: 'a1' } }, false, [], null)[0]).toMatch(/Choose the two columns/);
    expect(collectMergeErrors(byColumn, false, [], null)).toEqual([]);
    expect(buildMergeParams({ ...byColumn, kind: 'rows' }).match).toBeUndefined();
  });
});
