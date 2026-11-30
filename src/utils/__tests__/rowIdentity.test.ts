import { describe, it, expect } from 'vitest';
import { getRowKey, getRowKeyDeep, isSameRow, getRowKeys, extractRowKey, rowKeyToIndex } from '../rowIdentity';

describe('rowIdentity', () => {
  it('prefers row_key over id', () => {
    expect(getRowKey({ row_key: 'abc', id: 1 })).toBe('abc');
  });
  it('falls back to id and stringifies', () => {
    expect(getRowKey({ id: 12 })).toBe('12');
  });
  it('returns empty string when neither exists', () => {
    expect(getRowKey({})).toBe('');
    expect(getRowKey(null)).toBe('');
    expect(getRowKey(undefined)).toBe('');
  });
  it('supports composite opaque keys', () => {
    expect(getRowKey({ row_key: 'k1.abc' })).toBe('k1.abc');
  });
  it('getRowKeyDeep reads _meta', () => {
    expect(getRowKeyDeep({ _meta: { row_key: 'x' } })).toBe('x');
    expect(getRowKeyDeep({ _meta: { id: 5 } })).toBe('5');
    expect(getRowKeyDeep({ row_key: 'r', _meta: { id: 5 } })).toBe('r');
  });
  it('isSameRow compares keys and rejects empty', () => {
    expect(isSameRow({ row_key: 'a' }, { id: 'a' })).toBe(true);
    expect(isSameRow({}, {})).toBe(false);
  });
  it('getRowKeys drops empty keys', () => {
    expect(getRowKeys([{ id: 1 }, {}, { row_key: 'k' }])).toEqual(['1', 'k']);
  });
});

describe('extractRowKey', () => {
  it('finds the key in common response shapes', () => {
    expect(extractRowKey({ row_key: 'a' })).toBe('a');
    expect(extractRowKey({ data: { row_key: 'b' } })).toBe('b');
    expect(extractRowKey({ data: { record: { row_key: 'c' } } })).toBe('c');
    expect(extractRowKey({ data: { rows: [{ record: { row_key: 'd' } }] } })).toBe('d');
  });
  it('returns empty string when absent', () => {
    expect(extractRowKey(undefined)).toBe('');
    expect(extractRowKey({ data: {} })).toBe('');
  });
});

describe('rowKeyToIndex', () => {
  it('uses the value of numeric keys', () => {
    expect(rowKeyToIndex('10', 8)).toBe(2);
  });
  it('hashes non-numeric keys into range, stably', () => {
    const a = rowKeyToIndex('7b1c9f2e-uuid', 8);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(8);
    expect(rowKeyToIndex('7b1c9f2e-uuid', 8)).toBe(a);
  });
});
