import { describe, it, expect } from 'vitest';
import { matchesFilter } from '../filterUtils';

const columns = [{ key: 'l', id: 'l', title: 'L', type: 'lookup' }];
const run = (cell: unknown, f: Record<string, any>) => matchesFilter({ data: { l: cell } }, { column: 'l', ...f }, columns);

describe('lookup of a date field', () => {
  const range = (from: string, to?: string) => JSON.stringify({ from, to });
  it('matches when any date is within the range', () => {
    expect(run(['2024-05-10', '2025-01-01'], { operator: 'range', value: range('2024-05-01', '2024-05-31') })).toBe(true);
    expect(run(['2025-01-01'], { operator: 'range', value: range('2024-05-01', '2024-05-31') })).toBe(false);
  });
  it('uses a single day when there is no end, and passes without a start', () => {
    expect(run(['2024-05-10'], { operator: 'range', value: range('2024-05-10') })).toBe(true);
    expect(run(['2024-05-10'], { operator: 'range', value: '' })).toBe(true);
  });
  it('reads the day of a date time and ignores non-dates', () => {
    expect(run(['2024-05-10T12:00:00'], { operator: 'range', value: range('2024-05-10', '2024-05-10') })).toBe(true);
    expect(run(['not a date'], { operator: 'range', value: range('2024-05-10', '2024-05-10') })).toBe(false);
  });
});

describe('lookup of a user field', () => {
  it('matches any wanted id', () => {
    expect(run(['u1,u2'], { operator: 'is equal', lookupType: 'user', value: 'u2' })).toBe(true);
    expect(run(['u1'], { operator: 'is equal', lookupType: 'user', value: 'u2' })).toBe(false);
  });
  it('supports is not equal and an empty wanted list', () => {
    expect(run(['u1'], { operator: 'is not equal', lookupType: 'user', value: 'u1' })).toBe(false);
    expect(run(['u1'], { operator: 'is not equal', lookupType: 'user', value: 'u2' })).toBe(true);
    expect(run(['u1'], { operator: 'is equal', lookupType: 'user', value: '' })).toBe(true);
  });
  it('handles is empty and is not empty', () => {
    expect(run([], { operator: 'is empty', lookupType: 'user', value: '' })).toBe(true);
    expect(run([[null, '']], { operator: 'is empty', lookupType: 'user', value: '' })).toBe(true);
    expect(run(['u1'], { operator: 'is not empty', lookupType: 'user', value: '' })).toBe(true);
  });
});

describe('lookup of a multi-select, percent and json field', () => {
  it('compares the options of a multi-select as one value', () => {
    expect(run([['a', 'b'], 'c'], { operator: 'contains any of', lookupType: 'multiSelect', value: ['c'] })).toBe(true);
    expect(run([['a']], { operator: 'contains any of', lookupType: 'multiSelect', value: ['z'] })).toBe(false);
  });
  it('compares percent values, any for positive and all for negative operators', () => {
    expect(run([10, 20], { operator: 'is equal', lookupType: 'percent', value: '20' })).toBe(true);
    expect(run([10, 20], { operator: 'is not equal', lookupType: 'percent', value: '20' })).toBe(false);
    expect(run([10, 20], { operator: 'is not equal', lookupType: 'percent', value: '30' })).toBe(true);
  });
  it('treats no value as matching a negative operator only', () => {
    expect(run([], { operator: 'is not equal', lookupType: 'json', value: 'x' })).toBe(true);
    expect(run([], { operator: 'is equal', lookupType: 'json', value: 'x' })).toBe(false);
  });
  it('compares json text, including objects', () => {
    expect(run([{ a: 1 }], { operator: 'contains', lookupType: 'json', value: '"a":1' })).toBe(true);
    expect(run([{ a: 1 }], { operator: 'does not contain', lookupType: 'json', value: 'zzz' })).toBe(true);
  });
  it('compares an object cell in a plain text filter', () => {
    expect(matchesFilter({ data: { t: { a: 1 } } }, { column: 't', operator: 'contains', value: '"a"' }, [{ key: 't', type: 'text' }])).toBe(true);
  });
});
