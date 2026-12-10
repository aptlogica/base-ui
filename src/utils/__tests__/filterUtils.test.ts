/**
 * LEARNING EXAMPLE: Testing array/collection functions
 * 
 * This demonstrates testing functions that work with arrays and objects.
 */

import { describe, it, expect } from 'vitest';
import {
  parseMultiSelectValue,
  matchesFilter,
  applyFilters,
  operatorRequiresValue,
  isFilterComplete,
  getDefaultOperator,
  formatDurationValue,
  normalizeFilterValue,
  getVisibleColumns,
  getDisplayDecimals,
  roundToDisplay,
  lookupLabels,
} from '../filterUtils';

describe('parseMultiSelectValue', () => {
  // Test 1: Simple array of strings (happy path)
  it('should return array of strings as-is', () => {
    const input = ['apple', 'banana', 'cherry'];
    const result = parseMultiSelectValue(input);
    
    expect(result).toEqual(['apple', 'banana', 'cherry']);
    expect(result).toHaveLength(3);
  });

  // Test 2: Array of objects with 'option' property
  it('should extract option property from objects', () => {
    const input = [
      { option: 'red' },
      { option: 'blue' },
      { option: 'green' }
    ];
    const result = parseMultiSelectValue(input);
    
    expect(result).toEqual(['red', 'blue', 'green']);
  });

  // Test 3: Mixed array (strings, objects, numbers)
  it('should handle mixed array types', () => {
    const input = [
      'apple',
      { option: 'banana' },
      123, // number
      true // boolean
    ];
    const result = parseMultiSelectValue(input);
    
    expect(result).toEqual(['apple', 'banana', '123', 'true']);
  });

  // Test 4: JSON string input
  it('should parse JSON string to array', () => {
    const input = '["red", "blue", "green"]';
    const result = parseMultiSelectValue(input);
    
    expect(result).toEqual(['red', 'blue', 'green']);
  });

  // Test 5: JSON string with objects
  it('should parse JSON string with objects', () => {
    const input = '[{"option":"red"},{"option":"blue"}]';
    const result = parseMultiSelectValue(input);
    
    expect(result).toEqual(['red', 'blue']);
  });

  // Test 6: Empty array
  it('should return empty array for empty input', () => {
    expect(parseMultiSelectValue([])).toEqual([]);
    expect(parseMultiSelectValue('')).toEqual([]);
  });

  // Test 7: Invalid JSON string (should handle gracefully)
  it('should handle invalid JSON string', () => {
    const result = parseMultiSelectValue('not-json');
    // Should return array with the string itself
    expect(result).toEqual(['not-json']);
  });

  // Test 8: Single string value
  it('should convert single string to array', () => {
    const result = parseMultiSelectValue('single-value');
    expect(result).toEqual(['single-value']);
  });

  // Test 9: Array with nested objects (without 'option')
  it('should convert objects without option to string', () => {
    const input = [{ name: 'test' }, { id: 123 }];
    const result = parseMultiSelectValue(input);
    
    // Should convert to string representation
    expect(result).toHaveLength(2);
    expect(typeof result[0]).toBe('string');
  });
});

describe('matchesFilter and applyFilters', () => {
  const columns = [
    { key: 'name', uidt: 'text' },
    { key: 'status', uidt: 'select' },
    { key: 'tags', uidt: 'multiSelect' },
    { key: 'score', uidt: 'number' },
    { key: 'done', uidt: 'boolean' },
    { key: 'due', uidt: 'date' },
  ];

  const card = {
    data: {
      name: 'Alpha Task',
      status: 'Open',
      tags: ['red', 'blue'],
      score: 10,
      done: true,
      due: '2026-01-10',
    },
  };

  it('handles text/select/multiselect comparisons', () => {
    expect(matchesFilter(card, { column: 'name', operator: 'contains', value: 'alpha' }, columns)).toBe(true);
    expect(matchesFilter(card, { column: 'status', operator: 'is equal', value: 'Open' }, columns)).toBe(true);
    expect(matchesFilter(card, { column: 'tags', operator: 'contains any of', value: ['green', 'red'] }, columns)).toBe(true);
    expect(matchesFilter(card, { column: 'tags', operator: 'does not contain any of', value: ['yellow'] }, columns)).toBe(true);
  });

  it('handles numeric/boolean/date operators', () => {
    expect(matchesFilter(card, { column: 'score', operator: 'greater than', value: 9 }, columns)).toBe(true);
    expect(matchesFilter(card, { column: 'done', operator: 'is checked', value: '' }, columns)).toBe(true);
    expect(matchesFilter(card, { column: 'due', operator: 'range', value: JSON.stringify({ from: '2026-01-01', to: '2026-01-31' }) }, columns)).toBe(true);
  });

  it('handles empty checks and not-equal comparisons', () => {
    const localCard = { data: { name: '', score: null, status: 'Open', tags: ['red'] } };
    expect(matchesFilter(localCard, { column: 'name', operator: 'is empty', value: '' }, columns)).toBe(true);
    expect(matchesFilter(localCard, { column: 'score', operator: 'is empty', value: '' }, columns)).toBe(true);
    expect(matchesFilter(localCard, { column: 'status', operator: 'is not equal', value: 'Closed' }, columns)).toBe(true);
    expect(matchesFilter(localCard, { column: 'tags', operator: 'is not equal', value: ['blue'] }, columns)).toBe(true);
  });

  it('handles select contains any of with array and string', () => {
    expect(matchesFilter(card, { column: 'status', operator: 'contains any of', value: ['Open', 'Closed'] }, columns)).toBe(true);
    expect(matchesFilter(card, { column: 'status', operator: 'contains any of', value: 'Closed,Open' }, columns)).toBe(true);
    expect(matchesFilter(card, { column: 'status', operator: 'does not contain any of', value: ['Done'] }, columns)).toBe(true);
  });

  it('handles boolean normalization and invalid numeric/date values', () => {
    const localColumns = [
      { key: 'done', uidt: 'boolean' },
      { key: 'score', uidt: 'number' },
      { key: 'due', uidt: 'date' },
    ];
    const localCard = { data: { done: '1', score: 'not-a-number', due: 'invalid' } };
    expect(matchesFilter(localCard, { column: 'done', operator: 'is checked', value: '' }, localColumns)).toBe(true);
    expect(matchesFilter(localCard, { column: 'score', operator: 'greater than', value: 1 }, localColumns)).toBe(false);
    expect(matchesFilter(localCard, { column: 'due', operator: 'range', value: JSON.stringify({ from: '2026-01-01', to: '2026-01-31' }) }, localColumns)).toBe(false);
  });

  it('returns true when referenced column is missing', () => {
    expect(matchesFilter(card, { column: 'missing', operator: 'is equal', value: 'x' }, columns)).toBe(true);
  });

  it('handles select contains any of with non-array value', () => {
    expect(matchesFilter(card, { column: 'status', operator: 'contains any of', value: 123 }, columns)).toBe(false);
  });

  it('handles boolean not checked', () => {
    const localColumns = [{ key: 'done', uidt: 'boolean' }];
    const localCard = { data: { done: false } };
    expect(matchesFilter(localCard, { column: 'done', operator: 'is not checked', value: '' }, localColumns)).toBe(true);
  });

  it('handles date range matching for a single day and for multiple days', () => {
    const localColumns = [{ key: 'due', uidt: 'date' }];
    const localCard = { data: { due: '2026-01-10' } };
    // blank "to" filters a single day
    expect(matchesFilter(localCard, { column: 'due', operator: 'range', value: JSON.stringify({ from: '2026-01-10', to: '' }) }, localColumns)).toBe(true);
    expect(matchesFilter(localCard, { column: 'due', operator: 'range', value: JSON.stringify({ from: '2026-01-11', to: '' }) }, localColumns)).toBe(false);
    // both bounds filter an inclusive range
    expect(matchesFilter(localCard, { column: 'due', operator: 'range', value: JSON.stringify({ from: '2026-01-01', to: '2026-01-10' }) }, localColumns)).toBe(true);
    // no "from" never matches
    expect(matchesFilter(localCard, { column: 'due', operator: 'range', value: JSON.stringify({ from: '', to: '2026-01-31' }) }, localColumns)).toBe(false);
  });

  it('falls back to string comparison for unknown types', () => {
    const localColumns = [{ key: 'misc', uidt: 'unknown' }];
    const localCard = { data: { misc: 'Alpha' } };
    expect(matchesFilter(localCard, { column: 'misc', operator: 'contains', value: 'alp' }, localColumns)).toBe(true);
  });

  it('applies filters with AND/OR logic correctly', () => {
    const cards = [
      { data: { name: 'Alpha', score: 10 } },
      { data: { name: 'Beta', score: 2 } },
      { data: { name: 'Gamma', score: 20 } },
    ];

    const filtered = applyFilters(cards, [
      { column: 'name', operator: 'contains', value: 'a', logic: 'AND' },
      { column: 'score', operator: 'greater than', value: 15, logic: 'OR' },
    ], [{ key: 'name', uidt: 'text' }, { key: 'score', uidt: 'number' }]);

    expect(filtered).toHaveLength(3);

    const andFiltered = applyFilters(cards, [
      { column: 'name', operator: 'contains', value: 'a', logic: 'AND' },
      { column: 'score', operator: 'greater than', value: 15, logic: 'AND' },
    ], [{ key: 'name', uidt: 'text' }, { key: 'score', uidt: 'number' }]);

    expect(andFiltered.map((c: any) => c.data.name)).toEqual(['Gamma']);
  });
});

describe('filter helper utilities', () => {
  it('checks operator value requirements and filter completeness', () => {
    expect(operatorRequiresValue('is empty')).toBe(false);
    expect(operatorRequiresValue('is equal')).toBe(true);
    expect(operatorRequiresValue('is not checked')).toBe(false);

    expect(isFilterComplete({ column: 'name', operator: 'is equal', value: 'x' })).toBe(true);
    expect(isFilterComplete({ column: 'name', operator: 'is empty', value: '' })).toBe(true);
    expect(isFilterComplete({ column: '', operator: 'is equal', value: 'x' })).toBe(false);
  });

  it('resolves default operator and normalizes values', () => {
    expect(getDefaultOperator('number')).toBe('is equal');
    expect(getDefaultOperator('unknown-type')).toBe('is equal');

    expect(normalizeFilterValue({ operator: 'is empty', value: 'abc' }, 'abc')).toBe('');
    expect(normalizeFilterValue({ operator: 'is equal', value: ' abc ' }, undefined)).toBe('abc');
    expect(normalizeFilterValue({ operator: 'is equal', value: 'abc' }, '   ')).toBe('');
  });

  it('handles incomplete filters and input overrides', () => {
    expect(isFilterComplete({ column: 'name', operator: 'is equal', value: '' })).toBe(false);
    expect(isFilterComplete({ column: 'name', operator: 'is equal', value: '' }, 'x')).toBe(true);
  });

  it('formats duration values across supported formats', () => {
    expect(formatDurationValue(90, 'h:mm')).toBe('1:30');
    expect(formatDurationValue(90, 'h:mm:ss')).toBe('1:30:00');
    expect(formatDurationValue(1500, 'd:h:mm')).toBe('1:01:00');
    expect(formatDurationValue(5, 'custom')).toBe('5');
  });

  it('filters visible columns by id and excluded types', () => {
    const cols = [
      { key: 'id', uidt: 'number' },
      { key: 'name', uidt: 'text' },
      { column_name: 'status', uidt: 'select' },
      { key: 'meta', uidt: 'json' },
    ];

    const visible = getVisibleColumns(cols, ['json', 'select']);
    expect(visible.map((c) => c.key || c.column_name)).toEqual(['name']);
  });
});



describe('applyFilters joins conditions from first to last', () => {
  const columns = [{ key: 'a', type: 'number' }, { key: 'b', type: 'number' }];
  const rows = [{ a: 1, b: 1 }];

  it('a later OR can still match after an AND that failed', () => {
    // (a > 5 AND b > 0) OR b < 10  ->  false OR true
    const filters = [
      { column: 'a', operator: 'greater than', value: '5' },
      { column: 'b', operator: 'greater than', value: '0', logic: 'AND' },
      { column: 'b', operator: 'less than', value: '10', logic: 'OR' },
    ];
    expect(applyFilters(rows, filters, columns)).toHaveLength(1);
  });
});

describe('filters on a link field', () => {
  const columns = [{ key: 'orders', id: 'c-orders', title: 'Orders', type: 'links' }];
  const rows = [
    { data: { orders: [{ id: 1 }, { id: 2 }] } },
    { data: { orders: [] } },
    { data: { orders: [{ id: 3 }] } },
  ];
  const names: Record<number, string> = { 1: 'Order-101', 2: 'Order-102', 3: 'Order-205' };
  // what the grid builds from the records of the linked table
  const labels = { orders: (cell: unknown) => (Array.isArray(cell) ? cell.map((i: { id: number }) => names[i.id]) : []) };
  const pick = (operator: string, chosen: string[] = []) =>
    applyFilters(rows, [{ column: 'orders', operator, value: chosen.length ? JSON.stringify(chosen) : '' }], columns, labels).map(r => rows.indexOf(r));

  it('does not hide any row while no record is chosen, whatever the operator', () => {
    for (const operator of ['is equal', 'is not equal', 'contains any of', 'does not contain any of', 'does not contains any of']) {
      expect(pick(operator)).toEqual([0, 1, 2]);
    }
    expect(applyFilters(rows, [{ column: 'orders', operator: 'contains any of', value: '[]' }], columns, labels)).toHaveLength(3);
  });

  it('does not hide any row for an operator a link does not have', () => {
    expect(pick('contains', ['Order-101'])).toEqual([0, 1, 2]);
  });

  it('names a linked row by its key when the grid has no names for the link yet', () => {
    const keys = applyFilters(rows, [{ column: 'orders', operator: 'contains any of', value: '["3"]' }], columns);
    expect(keys.map(r => rows.indexOf(r))).toEqual([2]);
  });

  it('is empty / is not empty look at whether the row has links', () => {
    expect(pick('is empty')).toEqual([1]);
    expect(pick('is not empty')).toEqual([0, 2]);
  });

  it('contains any of matches when a linked row has one of the chosen names, ignoring case', () => {
    expect(pick('contains any of', ['order-101'])).toEqual([0]);
    expect(pick('contains any of', ['Order-102', 'Order-205'])).toEqual([0, 2]);
    expect(pick('contains any of', ['nothing'])).toEqual([]);
  });

  it('does not contain any of matches when no linked row has a chosen name, also a row with no links', () => {
    expect(pick('does not contain any of', ['Order-101'])).toEqual([1, 2]);
    expect(pick('does not contains any of', ['Order-101'])).toEqual([1, 2]);
  });

  it('is equal needs the same names, is not equal the opposite', () => {
    expect(pick('is equal', ['Order-101', 'Order-102'])).toEqual([0]);
    expect(pick('is equal', ['Order-101'])).toEqual([]);
    expect(pick('is not equal', ['Order-205'])).toEqual([0, 1]);
  });

  it('without the linked table the keys are the names', () => {
    const got = applyFilters(rows, [{ column: 'orders', operator: 'contains any of', value: '["3"]' }], columns);
    expect(got).toEqual([rows[2]]);
  });
});

describe('filters on a lookup field', () => {
  const columns = [{ key: 'city', id: 'c-city', title: 'City', type: 'lookup' }];
  const rows = [
    { data: { city: ['Pune', 'Mumbai'] } },
    { data: { city: [] } },
    { data: { city: 'Delhi' } },
    { data: { city: null } },
    { data: { city: [5] } },
  ];
  const pick = (operator: string, value = '') =>
    applyFilters(rows, [{ column: 'city', operator, value }], columns).map(r => rows.indexOf(r));

  it('is empty / is not empty look at whether the lookup shows a value', () => {
    expect(pick('is empty')).toEqual([1, 3]);
    expect(pick('is not empty')).toEqual([0, 2, 4]);
  });

  it('contains any of matches when a value is one of the chosen ones, ignoring case', () => {
    expect(pick('contains any of', '["pune"]')).toEqual([0]);
    expect(pick('contains any of', '["Delhi","Mumbai"]')).toEqual([0, 2]);
    expect(pick('contains any of', '["nothing"]')).toEqual([]);
  });

  it('reads plain text with commas as a list of values', () => {
    expect(pick('contains any of', 'pune, delhi')).toEqual([0, 2]);
  });

  it('does not contain any of is also true for an empty lookup', () => {
    expect(pick('does not contain any of', '["Pune"]')).toEqual([1, 2, 3, 4]);
    expect(pick('does not contains any of', '["Pune"]')).toEqual([1, 2, 3, 4]);
  });

  it('is equal needs the same values, is not equal the opposite', () => {
    expect(pick('is equal', '["Mumbai","Pune"]')).toEqual([0]);
    expect(pick('is equal', '["Pune"]')).toEqual([]);
    expect(pick('is equal', 'Delhi')).toEqual([2]);
    expect(pick('is not equal', '["Delhi"]')).toEqual([0, 1, 3, 4]);
  });

  it('compares a number as text', () => {
    expect(pick('is equal', '["5"]')).toEqual([4]);
  });

  it('does not hide any row while no value is chosen', () => {
    expect(pick('contains any of')).toEqual([0, 1, 2, 3, 4]);
  });
});


describe('filters on a decimal column compare what the column shows', () => {
  const columns = [{ key: 'price', id: 'c-price', title: 'Price', type: 'decimal', meta: JSON.stringify({ precision: '1.0' }) }];
  const rows = [{ data: { price: 73.09 } }, { data: { price: 73.14 } }, { data: { price: 73.2 } }, { data: { price: null } }];
  const pick = (operator: string, value: string) =>
    applyFilters(rows, [{ column: 'price', operator, value }], columns).map(r => rows.indexOf(r));

  it('is equal finds the value as shown (73.09 shows 73.1)', () => {
    expect(pick('is equal', '73.1')).toEqual([0, 1]);
  });

  it('still finds a row by the value typed rounded the same way', () => {
    expect(pick('is equal', '73.09')).toEqual([0, 1]);
  });

  it('range operators use the shown value', () => {
    expect(pick('greater than', '73.1')).toEqual([2]);
    expect(pick('less than or equal', '73.1')).toEqual([0, 1]);
  });

  it('reads the precision from config as well, and uses two decimals when none is set', () => {
    const cfg = [{ key: 'price', type: 'decimal', config: { precision: '1.00' } }];
    expect(applyFilters(rows, [{ column: 'price', operator: 'is equal', value: '73.09' }], cfg)).toHaveLength(1);
    const none = [{ key: 'price', type: 'decimal' }];
    expect(applyFilters(rows, [{ column: 'price', operator: 'is equal', value: '73.14' }], none)).toHaveLength(1);
  });

  it('leaves a number column exact', () => {
    const num = [{ key: 'price', type: 'number' }];
    expect(applyFilters(rows, [{ column: 'price', operator: 'is equal', value: '73.1' }], num)).toHaveLength(0);
  });
});

describe('getDisplayDecimals', () => {
  it('reads decimal patterns and currency numbers', () => {
    expect(getDisplayDecimals({ type: 'decimal', config: { precision: '1.0' } })).toBe(1);
    expect(getDisplayDecimals({ type: 'decimal', config: { precision: '1.000' } })).toBe(3);
    expect(getDisplayDecimals({ type: 'currency', config: { precision: 0 } })).toBe(0);
    expect(getDisplayDecimals({ type: 'text' })).toBeNull();
  });
});

describe('a lookup filter can use resolvers for the shown text', () => {
  it('uses the resolver of the column when there is one', () => {
    const columns = [{ key: 'amt', type: 'lookup' }];
    const rows = [{ data: { amt: [73.09] } }];
    const resolvers = { amt: (cell: unknown) => (Array.isArray(cell) ? cell : [cell]).map(n => Number(n).toFixed(1)) };
    expect(applyFilters(rows, [{ column: 'amt', operator: 'is equal', value: '73.1' }], columns, resolvers)).toHaveLength(1);
    expect(applyFilters(rows, [{ column: 'amt', operator: 'is equal', value: '73.1' }], columns)).toHaveLength(0);
  });
});


describe('getDisplayDecimals reads the column settings', () => {
  it('reads settings kept as JSON text, and ignores text that is not an object', () => {
    expect(getDisplayDecimals({ type: 'decimal', meta: '{"precision":"1.00"}' })).toBe(2);
    expect(getDisplayDecimals({ type: 'decimal', meta: '{"precision":"1.000"}' })).toBe(3);
    // not JSON, JSON that is not an object, and no settings at all fall back to two decimals
    expect(getDisplayDecimals({ type: 'decimal', meta: 'not json' })).toBe(2);
    expect(getDisplayDecimals({ type: 'decimal', meta: '5' })).toBe(2);
    expect(getDisplayDecimals({ type: 'decimal' })).toBe(2);
  });

  it('reads the type from uidt when there is no type', () => {
    expect(getDisplayDecimals({ uidt: 'decimal', config: { precision: '1.0' } })).toBe(1);
    expect(getDisplayDecimals({})).toBeNull();
  });

  it('uses two decimals for a pattern without digits after the dot or without a dot', () => {
    expect(getDisplayDecimals({ type: 'decimal', config: { precision: '1.' } })).toBe(2);
    expect(getDisplayDecimals({ type: 'decimal', config: { precision: 3 } })).toBe(2);
  });

  it('uses two decimals for a currency without a usable number', () => {
    expect(getDisplayDecimals({ type: 'currency', config: { precision: '' } })).toBe(2);
    expect(getDisplayDecimals({ type: 'currency', config: { precision: null } })).toBe(2);
    expect(getDisplayDecimals({ type: 'currency', config: { precision: 'abc' } })).toBe(2);
    expect(getDisplayDecimals({ type: 'currency', config: { precision: '3' } })).toBe(3);
  });
});

describe('roundToDisplay', () => {
  const col = { type: 'decimal', config: { precision: '1.0' } };

  it('rounds a number to what the column shows', () => {
    expect(roundToDisplay(73.09, col)).toBe(73.1);
    expect(roundToDisplay('73.09', col)).toBe(73.1);
  });

  it('returns an empty value, text that is not a number and any other column as it is', () => {
    expect(roundToDisplay(null, col)).toBeNull();
    expect(roundToDisplay(undefined, col)).toBeUndefined();
    expect(roundToDisplay('', col)).toBe('');
    expect(roundToDisplay('abc', col)).toBe('abc');
    expect(roundToDisplay(73.09, { type: 'number' })).toBe(73.09);
  });
});

describe('lookupLabels', () => {
  it('writes a record as JSON and leaves out empty values', () => {
    expect(lookupLabels([{ a: 1 }, null, '', 'x', 5])).toEqual(['{"a":1}', 'x', '5']);
    expect(lookupLabels(undefined)).toEqual([]);
    expect(lookupLabels('one')).toEqual(['one']);
  });
});
