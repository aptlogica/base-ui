import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { ExportTableFilterEditor } from '../ExportTableFilterEditor';
import type { ExportFieldInfo, ExportFilterCondition } from '../../../service/baseExportService';

const useTableMock = vi.fn((..._args: unknown[]): { data: unknown } => ({ data: undefined }));
vi.mock('../../../hooks/useApi', () => ({
  useTable: (...args: unknown[]) => useTableMock(...args),
  useInsertRelationData: () => ({ mutateAsync: vi.fn() }),
  useGetTenantUsers: () => ({ data: undefined }),
}));
// the list of the picker is virtual; jsdom has no layout, so every row is shown
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 88,
    getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ index, start: index * 88 })),
    scrollToIndex: () => undefined,
    measureElement: () => undefined,
  }),
}));
// the user picker is a stand-in that picks several users, one user, or none
vi.mock('../../common/Fields', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../common/Fields')>()),
  User: ({ onChange }: { onChange: (value: unknown) => void }) => (
    <div>
      <button type="button" onClick={() => onChange(['u1', 'u2'])}>pick two users</button>
      <button type="button" onClick={() => onChange('u3')}>pick one user</button>
      <button type="button" onClick={() => onChange(null)}>clear users</button>
    </div>
  ),
}));
vi.mock('../../common/Toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

vi.mock('../../../types/fieldTypes', () => ({
  getFieldTypeIconComponent: vi.fn(() => null),
  getRelationTypeFromField: vi.fn(() => undefined),
}));

const fields: ExportFieldInfo[] = [
  { id: 'f-status', title: 'Status', uidt: 'select', options: ['Open', 'Paid'] },
  { id: 'f-amount', title: 'Amount', uidt: 'decimal' },
  { id: 'f-name', title: 'Name', uidt: 'text' },
];

describe('ExportTableFilterEditor (looks and works like the filter of a table view)', () => {
  it.each([
    ['select', 'Paid'],
    ['multiSelect', '["Paid"]'],
  ])('opens the options of a %s above the split and merge dialogs, and picks one', (uidt, value) => {
    const onChange = vi.fn();
    const field = { id: 'f-kind', title: 'Kind', uidt, options: ['Open', 'Paid'] };
    render(<ExportTableFilterEditor fields={[field]} conditions={[{ column: 'f-kind', operator: 'is equal', value: '' }]} onChange={onChange} />);
    fireEvent.click(screen.getByText(/^Select options?\.\.\.$/));
    const option = screen.getByText('Paid');
    // the dialogs are at 10040 and 10041
    expect(Number((option.closest('.fixed') as HTMLElement).style.zIndex)).toBeGreaterThan(10041);
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ column: 'f-kind', value })]);
  });

  it('opens the calendar of a date and the list of a time above the split and merge dialogs', () => {
    const pickers: ExportFieldInfo[] = [{ id: 'f-due', title: 'Due', uidt: 'date' }, { id: 'f-at', title: 'At', uidt: 'time' }];
    const onChange = vi.fn();
    const layerOf = (el: HTMLElement) => Number((el.closest('.fixed') as HTMLElement).style.zIndex);
    const { unmount } = render(<ExportTableFilterEditor fields={pickers} conditions={[{ column: 'f-due', operator: 'range', value: '' }]} onChange={onChange} />);
    fireEvent.click(screen.getByText('Select dates'));
    expect(layerOf(screen.getByText('Select date'))).toBeGreaterThan(10041);
    unmount();
    render(<ExportTableFilterEditor fields={pickers} conditions={[{ column: 'f-at', operator: 'before', value: '08:00' }]} onChange={onChange} />);
    fireEvent.click(screen.getByText('08:00'));
    expect(layerOf(screen.getByText('09:00'))).toBeGreaterThan(10041);
    fireEvent.click(screen.getByText('09:00'));
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ column: 'f-at', value: '09:00' })]);
  });

  it('adds a first condition with the first field and its default operator', () => {
    const onChange = vi.fn();
    render(<ExportTableFilterEditor fields={fields} conditions={[]} onChange={onChange} />);
    fireEvent.click(screen.getByText('Add filter'));
    expect(onChange).toHaveBeenCalledWith([{ column: 'f-status', operator: 'is equal', value: '' }]);
  });

  it('a next condition joins with AND by default', () => {
    const onChange = vi.fn();
    const first: ExportFilterCondition = { column: 'f-amount', operator: 'is equal', value: '1' };
    render(<ExportTableFilterEditor fields={fields} conditions={[first]} onChange={onChange} />);
    fireEvent.click(screen.getByText('Add filter'));
    expect(onChange.mock.calls[0][0][1]).toMatchObject({ logic: 'AND' });
  });

  it('shows Where for the first condition and the join of the next ones, which can be changed', () => {
    const onChange = vi.fn();
    const conds: ExportFilterCondition[] = [
      { column: 'f-name', operator: 'contains', value: 'a' },
      { column: 'f-amount', operator: 'greater than', value: '5', logic: 'OR' },
    ];
    render(<ExportTableFilterEditor fields={fields} conditions={conds} onChange={onChange} />);
    expect(screen.getByText('Where')).toBeTruthy();
    const join = screen.getByLabelText('Join with the previous condition');
    expect(join.textContent).toContain('OR');
    fireEvent.click(join);
    fireEvent.click(screen.getByText('AND'));
    expect(onChange.mock.calls[0][0][1]).toMatchObject({ logic: 'AND' });
  });

  it('offers the operators of the field type, and changing one is kept', () => {
    const onChange = vi.fn();
    render(<ExportTableFilterEditor fields={fields} conditions={[{ column: 'f-amount', operator: 'is equal', value: '3' }]} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Operator'));
    expect(screen.queryByText('contains')).toBeNull();
    fireEvent.click(screen.getByText('greater than'));
    expect(onChange).toHaveBeenCalledWith([{ column: 'f-amount', operator: 'greater than', value: '3' }]);
  });

  it('changing the field resets the operator and the value', () => {
    const onChange = vi.fn();
    render(<ExportTableFilterEditor fields={fields} conditions={[{ column: 'f-name', operator: 'contains', value: 'abc' }]} onChange={onChange} />);
    // the field dropdown shows the chosen field; opening it lists every field
    fireEvent.click(screen.getByText('Name'));
    fireEvent.click(within(screen.getByTestId('export-filter-field-options-0')).getByText('Amount'));
    expect(onChange).toHaveBeenCalledWith([{ column: 'f-amount', operator: 'is equal', value: '' }]);
  });

  it('typing a value updates the condition; a number field takes a number', () => {
    const onChange = vi.fn();
    render(<ExportTableFilterEditor fields={fields} conditions={[{ column: 'f-amount', operator: 'is equal', value: '' }]} onChange={onChange} />);
    const input = screen.getByLabelText('Value') as HTMLInputElement;
    expect(input.type).toBe('number');
    fireEvent.change(input, { target: { value: '42' } });
    expect(onChange).toHaveBeenCalledWith([{ column: 'f-amount', operator: 'is equal', value: '42' }]);
  });

  it('an operator that needs no value shows no value input', () => {
    render(<ExportTableFilterEditor fields={fields} conditions={[{ column: 'f-name', operator: 'is empty', value: '' }]} onChange={vi.fn()} />);
    expect(screen.queryByLabelText('Value')).toBeNull();
  });

  it('removes a condition', () => {
    const onChange = vi.fn();
    render(<ExportTableFilterEditor fields={fields} conditions={[{ column: 'f-name', operator: 'is empty', value: '' }]} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Remove filter'));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('a click outside closes an open menu', () => {
    render(<ExportTableFilterEditor fields={fields} conditions={[{ column: 'f-amount', operator: 'is equal', value: '3' }]} onChange={vi.fn()} />);
    fireEvent.click(screen.getByLabelText('Operator'));
    expect(screen.getByText('greater than')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText('greater than')).toBeNull();
  });

  it('renders the value control of a select, a multi-select and a date field', () => {
    const many: ExportFieldInfo[] = [
      { id: 'f-status', title: 'Status', uidt: 'select', options: ['Open', 'Paid'] },
      { id: 'f-tags', title: 'Tags', uidt: 'multiSelect', options: ['A', 'B'] },
      { id: 'f-due', title: 'Due', uidt: 'date' },
    ];
    const conds: ExportFilterCondition[] = [
      { column: 'f-status', operator: 'is equal', value: '' },
      { column: 'f-tags', operator: 'contains any of', value: '', logic: 'AND' },
      { column: 'f-due', operator: 'range', value: '', logic: 'AND' },
    ];
    const { container } = render(<ExportTableFilterEditor fields={many} conditions={conds} onChange={vi.fn()} />);
    // three rows, each with its own value control
    expect(container.querySelectorAll('.mb-3').length).toBe(3);
  });

  it('a date is filtered like in a table view: a range picker and no operator to choose', () => {
    const dates: ExportFieldInfo[] = [{ id: 'f-due', title: 'Due', uidt: 'date' }];
    const value = JSON.stringify({ from: '2026-01-01', to: '2026-01-31' });
    render(<ExportTableFilterEditor fields={dates} conditions={[{ column: 'f-due', operator: 'range', value }]} onChange={vi.fn()} />);
    expect(screen.queryByLabelText('Operator')).toBeNull();
    expect(document.body.textContent).toContain('2026');
  });

  it('choosing a date range keeps it as {"from","to"}, like the table view filter does', () => {
    const onChange = vi.fn();
    const dates: ExportFieldInfo[] = [{ id: 'f-due', title: 'Due', uidt: 'date' }];
    render(<ExportTableFilterEditor fields={dates} conditions={[{ column: 'f-due', operator: 'range', value: '' }]} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /select dates/i }));
    fireEvent.click(screen.getByText('Last 7 days'));
    fireEvent.click(screen.getByText('Apply'));
    const [[next]] = onChange.mock.calls;
    expect(next[0].operator).toBe('range');
    const range = JSON.parse(next[0].value);
    expect(range.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(range.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('lists a link field with its table and offers the link operators, in the same row layout as other fields', () => {
    const onChange = vi.fn();
    const withLink: ExportFieldInfo[] = [...fields, { id: 'f-owner', title: 'Owner', uidt: 'links', linked_table: 'Users' }];
    const { rerender } = render(<ExportTableFilterEditor fields={withLink} conditions={[{ column: 'f-owner', operator: 'contains any of', value: '["Acme"]' }]} onChange={onChange} />);
    expect(screen.getByText('Owner (link to Users)')).toBeTruthy();
    expect(screen.queryByTestId('export-filter-link-help-0')).toBeNull();
    fireEvent.click(screen.getByLabelText('Operator'));
    expect(screen.getByText('does not contains any of')).toBeTruthy();
    fireEvent.click(screen.getByText('is not empty'));
    expect(onChange).toHaveBeenCalledWith([{ column: 'f-owner', operator: 'is not empty', value: '' }]);
    rerender(<ExportTableFilterEditor fields={withLink} conditions={[{ column: 'f-owner', operator: 'is empty', value: '' }]} onChange={onChange} />);
    expect(screen.queryByLabelText('Value')).toBeNull();
  });

  it('lists a lookup with the field it shows', () => {
    const withLookup: ExportFieldInfo[] = [...fields, { id: 'f-city', title: 'City', uidt: 'lookup', lookup_of: 'Customers.City' }];
    render(<ExportTableFilterEditor fields={withLookup} conditions={[{ column: 'f-city', operator: 'contains any of', value: '' }]} onChange={vi.fn()} />);
    expect(screen.getByText('City (lookup of Customers.City)')).toBeTruthy();
  });

  it('a link value uses the picker of the link field: search the linked records, add them, keep their names', () => {
    (useTableMock as any).mockReturnValue({
      data: { data: { columns: [{ id: 'col-name', column_name: 'name', title: 'Name', uidt: 'text' }], records: [{ id: 1, name: 'Acme' }, { id: 2, name: 'Globex' }, { id: 3, name: 'Initech' }] } },
    });
    const onChange = vi.fn();
    const link: ExportFieldInfo[] = [{ id: 'f-owner', title: 'Owner', uidt: 'links', linked_table: 'Customers', linked_table_id: 't-cust', display_column_id: 'col-name' }];
    const wrap = (value: string) => (
      <QueryClientProvider client={new QueryClient()}>
        <ExportTableFilterEditor fields={link} conditions={[{ column: 'f-owner', operator: 'contains any of', value }]} onChange={onChange} />
      </QueryClientProvider>
    );
    render(wrap('["Globex"]'));
    expect(useTableMock).toHaveBeenCalledWith('t-cust');
    // the chosen name is shown as a chip of the link field
    expect(screen.getByText('Globex')).toBeTruthy();
    // opening it shows the link picker
    fireEvent.click(screen.getByLabelText('Value - 1 record linked'));
    expect(screen.getByPlaceholderText('Search records to link...')).toBeTruthy();
    expect(screen.getByText(/1 of 3 selected/)).toBeTruthy();
    // adding a record adds its name to the value
    fireEvent.click(screen.getByLabelText('Link Acme'));
    expect(onChange).toHaveBeenCalledWith([{ column: 'f-owner', operator: 'contains any of', value: '["Globex","Acme"]' }]);
  });

  it('a link without a display column is typed, with no list (the server compares that column)', () => {
    (useTableMock as any).mockReturnValue({ data: undefined });
    render(<ExportTableFilterEditor fields={[{ id: 'f-owner', title: 'Owner', uidt: 'links', linked_table_id: 't-cust' }]} conditions={[{ column: 'f-owner', operator: 'contains', value: '' }]} onChange={vi.fn()} />);
    const input = screen.getByLabelText('Value');
    expect(input.getAttribute('placeholder')).toBe('Enter names, separated by commas');
  });

  it('a lookup of a user is filtered with a user picker, like in a table view: the users are ids separated by commas', () => {
    const onChange = vi.fn();
    render(<ExportTableFilterEditor fields={[{ id: 'f-rep', title: 'Rep', uidt: 'lookup', lookup_type: 'user' }]} conditions={[{ column: 'f-rep', operator: 'is equal', value: '' }]} onChange={onChange} />);
    expect(screen.queryByLabelText('Value')).toBeNull();
    fireEvent.click(screen.getByText('pick two users'));
    expect(onChange).toHaveBeenLastCalledWith([{ column: 'f-rep', operator: 'is equal', value: 'u1,u2' }]);
    fireEvent.click(screen.getByText('pick one user'));
    expect(onChange).toHaveBeenLastCalledWith([{ column: 'f-rep', operator: 'is equal', value: 'u3' }]);
    fireEvent.click(screen.getByText('clear users'));
    expect(onChange).toHaveBeenLastCalledWith([{ column: 'f-rep', operator: 'is equal', value: '' }]);
  });

  it('a lookup of a time gets the time operators and a time picker', () => {
    render(<ExportTableFilterEditor fields={[{ id: 'f-at', title: 'At', uidt: 'lookup', lookup_type: 'time' }]} conditions={[{ column: 'f-at', operator: 'before', value: '' }]} onChange={vi.fn()} />);
    expect(screen.getByLabelText('Operator').textContent).toContain('before');
    expect(screen.queryByLabelText('Value')).toBeNull();
  });

  it('a lookup of a percent gets the number operators and a number input', () => {
    render(<ExportTableFilterEditor fields={[{ id: 'f-share', title: 'Share', uidt: 'lookup', lookup_type: 'percent' }]} conditions={[{ column: 'f-share', operator: 'greater than', value: '' }]} onChange={vi.fn()} />);
    expect(screen.getByLabelText('Operator').textContent).toContain('greater than');
    expect(screen.getByLabelText('Value').getAttribute('type')).toBe('number');
  });
});
