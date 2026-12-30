// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilterPopover } from '../FilterPopover';

// The real MultiSelect and the real popover: the panel stops mousedown, so a multi-select must report its picks without
// waiting for its dropdown to close (that is what kept a multi-select filter from being added).
vi.mock('../../../../hooks/useLookupFilterColumns', () => ({ useLookupFilterColumns: (columns: unknown[]) => columns }));
vi.mock('../../../../hooks/useApi', () => ({
  useGetTenantUsers: vi.fn(() => ({ data: [], isLoading: false, error: null })),
}));

const columns: any[] = [
  {
    id: 'c1', key: 'tags', title: 'Tags', column_name: 'tags', uidt: 'multiSelect',
    config: { options: [{ option: 'Red', color: '#ff0000' }, { option: 'Green', color: '#00ff00' }] },
  },
  {
    id: 'c2', key: 'lk', title: 'Lookup tags', column_name: 'lk', uidt: 'multiSelect', lookupType: 'multiSelect',
    config: { options: [{ option: 'Red' }, { option: 'Green' }] },
  },
];

const pickOptions = async (...names: string[]) => {
  await userEvent.click(screen.getByRole('button', { name: /Select options/i }));
  for (const name of names) {
    const items = screen.getAllByText(name);
    await userEvent.click(items[items.length - 1]); // the option in the dropdown (a chip may show the same text)
  }
};

describe('FilterPopover with a multi-select field', () => {
  const onAddFilter = vi.fn();
  const onUpdateFilter = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const openNewFilter = async (field: string) => {
    render(<FilterPopover columns={columns} filters={[]} onAddFilter={onAddFilter} onRemoveFilter={vi.fn()} onUpdateFilter={onUpdateFilter} />);
    await userEvent.click(screen.getByRole('button', { name: /Filter/i }));
    await userEvent.click(screen.getByRole('button', { name: /Select field/i }));
    await userEvent.click(within(screen.getByTestId('filter-new-field-options')).getByText(field));
  };

  it('adds a multi-select filter with the options picked, with the dropdown still open', async () => {
    await openNewFilter('Tags');
    await pickOptions('Red', 'Green');

    const apply = document.querySelector('button[title="Apply filter"]') as HTMLButtonElement;
    expect(apply).toBeTruthy();
    await userEvent.click(apply);

    expect(onAddFilter).toHaveBeenCalledWith(expect.objectContaining({ column: 'tags', value: '["Red","Green"]' }));
  });

  it('adds a filter on a lookup of a multi-select, keeping its lookup type', async () => {
    await openNewFilter('Lookup tags');
    await pickOptions('Green');
    await userEvent.click(document.querySelector('button[title="Apply filter"]') as HTMLButtonElement);

    expect(onAddFilter).toHaveBeenCalledWith(
      expect.objectContaining({ column: 'lk', value: '["Green"]', lookupType: 'multiSelect' })
    );
  });

  it('saves a pick on an existing multi-select filter at once', async () => {
    render(
      <FilterPopover
        columns={columns}
        filters={[{ column: 'tags', operator: 'contains any of', value: '' }]}
        onAddFilter={onAddFilter}
        onRemoveFilter={vi.fn()}
        onUpdateFilter={onUpdateFilter}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: /Filter/i }));
    await pickOptions('Red');

    expect(onUpdateFilter).toHaveBeenCalledWith(0, { value: '["Red"]' });
  });
});
