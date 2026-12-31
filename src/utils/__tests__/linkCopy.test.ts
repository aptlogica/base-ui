import { describe, expect, it } from 'vitest';
import { copiedLinkTableIds, isLinkCopied } from '../linkCopy';

const link = (type: string, entity_role: string, table = 't2') => ({ uidt: 'links', config: { entity_role, relation: { type, with: table } } });

describe('isLinkCopied', () => {
  it.each([
    ['many-to-many', 'source', true],
    ['many-to-many', 'target', true],
    ['has-many', 'target', true],
    ['has-many', 'source', false],
    ['one-to-one', 'source', false],
    ['one-to-one', 'target', false],
  ])('%s from the %s side: %s', (type, role, copied) => {
    expect(isLinkCopied(link(type, role))).toBe(copied);
  });

  it('is false for other fields and incomplete links', () => {
    expect(isLinkCopied({ uidt: 'lookup', config: link('many-to-many', 'source').config })).toBe(false);
    expect(isLinkCopied({ uidt: 'links' })).toBe(false);
  });
});

describe('copiedLinkTableIds', () => {
  it('lists each linked table once, only for copied links', () => {
    expect(copiedLinkTableIds([
      link('many-to-many', 'source', 'tags'), link('has-many', 'target', 'depts'), link('many-to-many', 'target', 'tags'),
      link('one-to-one', 'source', 'laptops'), { uidt: 'text' }, { uidt: 'links', config: { relation: { type: 'many-to-many' } } },
    ])).toEqual(['tags', 'depts']);
  });
});
