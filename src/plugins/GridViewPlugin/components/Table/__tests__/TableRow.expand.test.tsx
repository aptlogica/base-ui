import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TableRow } from '../components/TableRow';
import type { GridRecord, GridColumn } from '../../../types/grid.types';

vi.mock('../../../../../components/shared/table/EditableTableCell', () => ({
  EditableTableCell: () => <div />,
}));

const columns: GridColumn[] = [{ id: 'col-1', key: 'title', title: 'Title', type: 'text' }];
const row = { id: 'row-1', _meta: { id: 'row-1' }, data: { title: 'A' } } as unknown as GridRecord;
const base = { row, rowIndex: 0, columns, columnWidths: [200], isSelected: false, onSelect: vi.fn(), onCellChange: vi.fn(), tableId: 't' };

describe('TableRow expand arrow', () => {
  it('opens the row in the Edit record form', () => {
    const onExpand = vi.fn();
    render(<TableRow {...base} onExpand={onExpand} />);
    fireEvent.click(screen.getByRole('button', { name: 'Expand record' }));
    expect(onExpand).toHaveBeenCalledWith('row-1');
  });

  it('is not shown without an onExpand handler', () => {
    render(<TableRow {...base} />);
    expect(screen.queryByRole('button', { name: 'Expand record' })).toBeNull();
  });
});
