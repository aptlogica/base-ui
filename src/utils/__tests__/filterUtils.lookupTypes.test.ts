import { describe, it, expect } from 'vitest';
import { matchesFilter, timeToSeconds } from '../filterUtils';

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

describe('time of day', () => {
  it('reads a time in 24 hours or with AM / PM, with or without seconds', () => {
    expect(timeToSeconds('09:00')).toBe(9 * 3600);
    expect(timeToSeconds(' 9:05:07 ')).toBe(9 * 3600 + 5 * 60 + 7);
    expect(timeToSeconds('12:00 AM')).toBe(0);
    expect(timeToSeconds('12:30 pm')).toBe(12 * 3600 + 30 * 60);
    expect(timeToSeconds('1:30 PM')).toBe(13 * 3600 + 30 * 60);
  });
  it('is no time for text that is not a time of day', () => {
    for (const text of ['13:00 PM', '0:10 AM', '24:00', '10:60', '10:00:60', '10', '', null]) {
      expect(timeToSeconds(text)).toBeNull();
    }
  });

  const time = [{ key: 't', type: 'time' }];
  const at = (cell: unknown, operator: string, value: string) => matchesFilter({ data: { t: cell } }, { column: 't', operator, value }, time);
  it('compares a time field by the time it is', () => {
    expect(at('13:30', 'is equal', '1:30 PM')).toBe(true);
    expect(at('13:30', 'is equal', '13:30:00')).toBe(true);
    expect(at('13:30', 'is not equal', '13:30')).toBe(false);
    expect(at('09:00', 'before', '13:30')).toBe(true);
    expect(at('18:45', 'before', '13:30')).toBe(false);
    expect(at('18:45', 'after', '13:30')).toBe(true);
    expect(at('09:00', 'after', '13:30')).toBe(false);
  });
  it('an empty time or one that is not a time is equal only to the same text, and neither before nor after', () => {
    expect(at('', 'before', '13:30')).toBe(false);
    expect(at('soon', 'after', '13:30')).toBe(false);
    expect(at('soon', 'is equal', 'soon')).toBe(true);
    expect(at('soon', 'is not equal', '13:30')).toBe(true);
    expect(at('09:00', 'contains', '9')).toBe(true); // not an operator of a time
  });
});

describe('lookup of a time field', () => {
  it('matches when any time matches, and is not equal when none is equal', () => {
    expect(run(['09:00', '13:30'], { operator: 'before', value: '10:00', lookupType: 'time' })).toBe(true);
    expect(run(['13:30', '18:45'], { operator: 'before', value: '10:00', lookupType: 'time' })).toBe(false);
    expect(run(['13:30'], { operator: 'is equal', value: '1:30 PM', lookupType: 'time' })).toBe(true);
    expect(run(['09:00', '13:30'], { operator: 'is not equal', value: '13:30', lookupType: 'time' })).toBe(false);
    expect(run(['09:00'], { operator: 'is not equal', value: '13:30', lookupType: 'time' })).toBe(true);
    expect(run([], { operator: 'is empty', value: '', lookupType: 'time' })).toBe(true);
  });
});
