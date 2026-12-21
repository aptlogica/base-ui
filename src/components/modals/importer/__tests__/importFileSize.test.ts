import { describe, it, expect } from 'vitest';
import { formatFileSizeKb } from '../importFileSize';

describe('formatFileSizeKb', () => {
  it('is always in KB, with one decimal under 100 KB so a small file is never 0.0 MB', () => {
    expect(formatFileSizeKb(0)).toBe('0.0 KB');
    expect(formatFileSizeKb(410)).toBe('0.4 KB');
    expect(formatFileSizeKb(40_141)).toBe('39.2 KB');
    expect(formatFileSizeKb(1024)).toBe('1.0 KB');
  });

  it('is a whole number from 100 KB, with thousands separators', () => {
    expect(formatFileSizeKb(130_000)).toBe('127 KB');
    expect(formatFileSizeKb(3_965_000)).toBe('3,872 KB');
    expect(formatFileSizeKb(7 * 1024 * 1024)).toBe('7,168 KB');
  });

  it('never goes below zero', () => {
    expect(formatFileSizeKb(-5)).toBe('0.0 KB');
  });
});
