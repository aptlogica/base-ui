import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../../../components/common/Toast';
import { MergeTablesModal } from '../MergeTablesModal';
import { buildMergeParams, filterFieldsOf, INTO_NEW } from '../mergeTablesHelpers';

const mockPreview = vi.fn();
// The previews that only ask about the name of the new table
const mockName = vi.fn();
const nameAnswer = (title: string, errors: string[] = []) => ({ data: { result: { title, sample_rows: [], columns: [] }, errors, warnings: [] } });
const mockMerge = vi.fn();

vi.mock('../../../../../service/clientService', () => ({
  getTablesByBaseIdService: () =>
    Promise.resolve({ data: [{ model: { id: 'm1', title: 'Customers' } }, { model: { id: 't2', title: 'Customers 2026' } }] }),
  getColumnsByTableIdService: () =>
    Promise.resolve({
      data: [
        { id: 'd0', title: 'Name', uidt: 'text', order_index: 1, system: false },
        { id: 'd1', title: 'Mobile', uidt: 'text', order_index: 2, system: false },
        { id: 'dl', title: 'Orders', uidt: 'links', order_index: 3, system: false },
      ],
    }),
  previewMergeTablesService: (...args: any[]) => (args[1].name_only ? mockName(...args) : mockPreview(...args)),
  mergeTablesService: (...args: unknown[]) => mockMerge(...args),
}));

const tableData = {
  model: { id: 'm1', base_id: 'b1', title: 'Customers' },
  columns: [
    { id: 'c0', title: 'Name', uidt: 'text', order_index: 1, system: false },
    { id: 'c1', title: 'Phone', uidt: 'text', order_index: 2, system: false },
    { id: 'sys', title: 'Id', uidt: 'number', order_index: 0, system: true },
  ],
  records: [],
};

const preview = (over: Record<string, unknown> = {}) => ({
  data: {
    kind: 'rows',
    result: {
      title: 'Customers – merged', existing: false, column_count: 3, row_count: 3, added_rows: 3,
      columns: [{ id: 'c0', title: 'Name', uidt: 'text', from_table: 'Customers', new: false }],
      sample_rows: [{ c0: 'Ravi' }], sample_row_tables: ['Customers'],
    },
    errors: [],
    warnings: [],
    ...over,
  },
});

const renderModal = (props: Record<string, unknown> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MergeTablesModal isOpen onClose={vi.fn()} tableData={tableData as any} {...props} />
      </ToastProvider>
    </QueryClientProvider>,
  );

// The dialog uses the app's dropdown: open it by its name, then click the option
const pick = async (label: string, option: string) => {
  fireEvent.click(within(screen.getByLabelText(label)).getByRole('button'));
  const item = await waitFor(() => {
    const found = screen.getAllByText(option).find((el) => el.closest('li'));
    if (!found) throw new Error(`no option ${option}`);
    return found;
  });
  fireEvent.click(item);
};
const shown = (label: string) => within(screen.getByLabelText(label)).getByRole('button').textContent ?? '';

const header = (name: 'Current table' | 'Merge with') => screen.getByRole('button', { name: new RegExp(`^${name}`) });

const chooseOtherTable = async () => {
  await screen.findByLabelText('Table to merge with');
  await pick('Table to merge with', 'Customers 2026');
};

describe('MergeTablesModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPreview.mockResolvedValue(preview());
    mockName.mockResolvedValue(nameAnswer('Customers – merged 1'));
    mockMerge.mockResolvedValue({ data: { row_count: 3, added_rows: 3, table: { model: { id: 'n1', title: 'Customers – merged' } } } });
  });

  it('starts on rows, into a new table, keeping data, with the button disabled', () => {
    renderModal();
    expect(screen.getByText('Merge by')).toBeTruthy();
    expect((screen.getByLabelText('Rows') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/A new table/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/Keep data/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('button', { name: 'Merge Tables' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toBe('Choose a table to merge with.');
  });

  it('shows the two tables as accordions, one open at a time, starting on the table to choose', async () => {
    renderModal();
    expect(header('Merge with').getAttribute('aria-expanded')).toBe('true');
    expect(header('Merge with').textContent).toContain('No table chosen');
    expect(header('Current table').getAttribute('aria-expanded')).toBe('false');
    expect(header('Current table').textContent).toContain('All rows · All columns');
    expect(screen.queryByText('Which columns')).toBeNull();
    await chooseOtherTable();
    expect(await screen.findByText('Which columns')).toBeTruthy();
    expect(header('Merge with').textContent).toContain('Customers 2026');
    fireEvent.click(header('Current table'));
    expect(header('Current table').getAttribute('aria-expanded')).toBe('true');
    expect(header('Merge with').getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(header('Current table'));
    expect(header('Current table').getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps the chosen columns when an accordion is closed, and can clear the table', async () => {
    renderModal();
    await chooseOtherTable();
    fireEvent.click(await screen.findByLabelText('Mobile'));
    expect(header('Merge with').textContent).toContain('1 of 2 columns');
    fireEvent.click(header('Merge with'));
    expect(header('Merge with').textContent).toContain('1 of 2 columns');
    fireEvent.click(header('Merge with'));
    expect((screen.getByLabelText('Mobile') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByLabelText('Clear the table to merge with'));
    expect(header('Merge with').textContent).toContain('No table chosen');
  });

  it('offers date, time, phone number and user fields in the row filter', () => {
    const columns = ['date', 'time', 'phoneNumber', 'user', 'datetime'].map((uidt) => ({ id: uidt, title: uidt, uidt, options: [] }));
    expect(filterFieldsOf({ id: 't', title: 'T', columns }).map((f) => f.uidt)).toEqual(['date', 'time', 'phoneNumber', 'user']);
  });

  it('sends a filter value with the spaces it was typed with', () => {
    const table = { id: 't', title: 'T', columns: [{ id: 'c0', title: 'Name', uidt: 'text', options: [] }] };
    const params = buildMergeParams({
      kind: 'rows', tables: [table], thisId: 't', target: INTO_NEW, maps: {}, match: { mode: 'position' }, unmatched: 'keep', deleteData: false,
      choices: { t: { columnIds: null, conditions: [{ column: 'c0', operator: 'is equal', value: 'abc ' }] } },
    });
    expect(params.tables[0].filter?.conditions[0].value).toBe('abc ');
  });

  it('has nothing to choose for the table that is merged into', async () => {
    renderModal();
    await chooseOtherTable();
    fireEvent.click(await screen.findByLabelText('“Customers 2026”'));
    expect(header('Merge with').textContent).toContain('Keeps its data');
    expect(screen.queryByText('Which columns')).toBeNull();
  });

  it('maps the fields of the chosen table by name, the others as new columns, and leaves links out', async () => {
    renderModal();
    await chooseOtherTable();
    await screen.findByLabelText('Goes to: Name');
    expect(shown('Goes to: Name')).toContain('Name');
    expect(shown('Goes to: Mobile')).toContain('Add as a new column');
    expect(screen.queryByLabelText('Goes to: Orders')).toBeNull();
    await waitFor(() => expect(mockPreview).toHaveBeenCalled());
    const [id, params] = mockPreview.mock.calls.at(-1) as [string, any];
    expect(id).toBe('m1');
    expect(params.tables[1]).toEqual({ table_id: 't2', column_map: { d0: 'c0', d1: 'new' } });
  });

  it('merges rows into a new table with the request the server expects', async () => {
    renderModal();
    await chooseOtherTable();
    const button = screen.getByRole('button', { name: 'Merge Tables' }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    await pick('Goes to: Mobile', 'Phone');
    await waitFor(() => expect(mockPreview.mock.calls.at(-1)?.[1].tables[1].column_map.d1).toBe('c1'));
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(mockMerge).toHaveBeenCalled());
    expect(mockMerge).toHaveBeenCalledWith('m1', {
      kind: 'rows',
      tables: [{ table_id: 'm1' }, { table_id: 't2', column_map: { d0: 'c0', d1: 'c1' } }],
      delete_data: false,
    });
    expect(await screen.findByText('Merged')).toBeTruthy();
  });

  it('shows Match on (and no Columns to bring section) for a columns merge, and sends them', async () => {
    renderModal();
    await chooseOtherTable();
    fireEvent.click(screen.getByLabelText('Columns'));
    expect(await screen.findByText('Match on')).toBeTruthy();
    expect(screen.queryByText('Columns to bring')).toBeNull();
    expect(screen.getByText("Rows that don't match")).toBeTruthy();
    expect(screen.getByText(/Row 1 of “Customers 2026” goes with row 1 of “Customers”/)).toBeTruthy();
    expect((screen.getByLabelText(/Row position/) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByLabelText(/Match column of/)).toBeNull();
    expect(screen.queryByLabelText(/Loose matching/)).toBeNull();
    await waitFor(() => expect(mockPreview.mock.calls.at(-1)?.[1].kind).toBe('columns'));
    expect(mockPreview.mock.calls.at(-1)?.[1]).toEqual({
      kind: 'columns',
      tables: [{ table_id: 'm1' }, { table_id: 't2', column_ids: ['d0', 'd1'] }],
      delete_data: false,
      unmatched: 'keep',
    });
  });

  it('shows which table each preview row comes from in a rows merge', async () => {
    mockPreview.mockResolvedValue(preview({
      result: {
        title: 'Customers – merged', existing: false, column_count: 1, row_count: 2, added_rows: 2,
        columns: [{ id: 'c0', title: 'Name', uidt: 'text', from_table: 'Customers', new: false }],
        sample_rows: [{ c0: 'Ravi' }, { c0: 'Neha' }], sample_row_tables: ['Customers', 'Customers 2026'],
      },
    }));
    renderModal();
    await chooseOtherTable();
    expect(await screen.findByText('From table')).toBeTruthy();
    expect(screen.getAllByText('Customers 2026').length).toBeGreaterThan(1);
    expect(screen.getByText('Neha')).toBeTruthy();
  });

  it('tints the rows of each table and explains the merge in a rows merge', async () => {
    mockPreview.mockResolvedValue(preview({
      result: {
        title: 'Customers – merged', existing: false, column_count: 1, row_count: 2, added_rows: 2,
        columns: [{ id: 'c0', title: 'Name', uidt: 'text', from_table: 'Customers', new: false }],
        sample_rows: [{ c0: 'Ravi' }, { c0: 'Neha' }], sample_row_tables: ['Customers', 'Customers 2026'],
      },
    }));
    renderModal();
    await chooseOtherTable();
    const legend = await screen.findByTestId('merge-legend');
    expect(legend.textContent).toContain('Rows of Customers');
    expect(legend.textContent).toContain('followed by the rows of “Customers 2026”');
    expect(screen.getByText('Ravi').closest('tr')?.className).toContain('bg-emerald-50');
    expect(screen.getByText('Neha').closest('tr')?.className).toContain('bg-amber-50');
  });

  it('tints the columns of each table and explains the merge in a columns merge', async () => {
    mockPreview.mockResolvedValue(preview({
      kind: 'columns',
      result: {
        title: 'Customers – merged', existing: false, column_count: 2, row_count: 1, added_rows: 1,
        columns: [
          { id: 'c0', title: 'Name', uidt: 'text', from_table: 'Customers', new: false },
          { id: 'new:d1', title: 'Mobile', uidt: 'text', from_table: 'Customers 2026', new: true },
        ],
        sample_rows: [{ c0: 'Ravi', 'new:d1': '111' }], sample_row_tables: ['Customers'],
      },
    }));
    renderModal();
    await chooseOtherTable();
    fireEvent.click(screen.getByLabelText('Columns'));
    expect((await screen.findByTestId('merge-legend')).textContent).toContain('Columns of Customers 2026');
    await waitFor(() => expect(screen.getByText('111').closest('td')?.className).toContain('bg-amber-50'));
    expect(screen.getByText('Ravi').closest('td')?.className).toContain('bg-emerald-50');
  });

  it('explains in the preview area why there is no preview when the merge has errors', async () => {
    mockPreview.mockResolvedValue(preview({
      kind: 'columns',
      errors: ['“Customers 2026” has 3 rows with the value “Pune” in “City”.'],
      result: { title: 'x', existing: false, column_count: 1, row_count: 0, added_rows: 0, columns: [{ id: 'c0', title: 'Name', uidt: 'text', from_table: 'Customers', new: false }], sample_rows: [], sample_row_tables: [] },
    }));
    renderModal();
    await chooseOtherTable();
    fireEvent.click(screen.getByLabelText('Columns'));
    const box = await screen.findByTestId('merge-preview-blocked');
    expect(box.textContent).toContain('has 3 rows with the value “Pune”');
  });

  it('has no row filter in a columns merge (only the columns), and has one in a rows merge', async () => {
    renderModal();
    await chooseOtherTable();
    fireEvent.click(header('Current table'));
    expect(screen.getByText('Which rows')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Columns'));
    await screen.findByText('Match on');
    expect(screen.queryByText('Which rows')).toBeNull();
    expect(screen.getByText('Which columns')).toBeTruthy();
    // the other table picks its columns in its own accordion too, like a rows merge
    fireEvent.click(header('Merge with'));
    expect(screen.queryByText('Which rows')).toBeNull();
    expect(screen.getByText('Which columns')).toBeTruthy();
  });

  it('tints the existing rows and the added rows when merging into an existing table', async () => {
    mockPreview.mockResolvedValue(preview({
      result: {
        title: 'Customers 2026', existing: true, column_count: 1, row_count: 3, added_rows: 1,
        columns: [{ id: 'd0', title: 'Name', uidt: 'text', from_table: 'Customers 2026', new: false }],
        sample_rows: [{ d0: 'Neha' }, { d0: 'John' }, { d0: 'Ravi' }], sample_row_tables: ['Customers 2026', 'Customers 2026', 'Customers'],
      },
    }));
    renderModal();
    await chooseOtherTable();
    const legend = await screen.findByTestId('merge-legend');
    expect(legend.textContent).toContain('Existing rows of Customers 2026');
    expect(legend.textContent).toContain('1 rows added from “Customers”');
    expect(screen.getByText('Neha').closest('tr')?.className).toContain('bg-emerald-50');
    expect(screen.getByText('Ravi').closest('tr')?.className).toContain('bg-amber-50');
  });

  it('has a Select all box for the columns of the other table: none, then all again', async () => {
    renderModal();
    await chooseOtherTable();
    fireEvent.click(screen.getByLabelText('Columns'));
    const all = (await screen.findByLabelText('Select all columns')) as HTMLInputElement;
    expect(all.checked).toBe(true);
    fireEvent.click(all);
    await waitFor(() => expect((screen.getByLabelText('Select all columns') as HTMLInputElement).checked).toBe(false));
    expect((screen.getByLabelText('Name') as HTMLInputElement).checked).toBe(false);
    await waitFor(() => expect(screen.getAllByText(/Choose at least one column of “Customers 2026”/).length).toBeGreaterThan(0));
    fireEvent.click(screen.getByLabelText('Select all columns'));
    await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).checked).toBe(true));
  });

  it('can match column to column with a join type, and sends them', async () => {
    renderModal();
    await chooseOtherTable();
    fireEvent.click(screen.getByLabelText('Columns'));
    await screen.findByText('Match on');
    fireEvent.click(screen.getByLabelText(/Column to column/));
    // both columns are needed before there is a preview
    await waitFor(() => expect(screen.getByText(/Choose the two columns that match/)).toBeTruthy());
    await pick('Match column of Customers', 'Phone · text');
    await pick('Match column of Customers 2026', 'Mobile · text');
    fireEvent.click(screen.getByLabelText(/Keep only matching rows/));
    await waitFor(() => {
      const params = mockPreview.mock.calls.at(-1)?.[1];
      expect(params.match).toEqual({ mode: 'column', base_column_id: 'c1', column_id: 'd1' });
      expect(params.unmatched).toBe('drop');
    });
    fireEvent.click(screen.getByLabelText(/Keep all rows of both tables/));
    await waitFor(() => expect(mockPreview.mock.calls.at(-1)?.[1].unmatched).toBe('all'));
    // back to the position: no columns are sent
    fireEvent.click(screen.getByLabelText(/Row position/));
    await waitFor(() => expect(mockPreview.mock.calls.at(-1)?.[1].match).toBeUndefined());
  });

  it('merges into an existing table: no name, no "no match" choice, target_table_id sent', async () => {
    renderModal();
    await chooseOtherTable();
    fireEvent.click(screen.getByLabelText('Columns'));
    fireEvent.click(await screen.findByLabelText('“Customers 2026”'));
    expect(screen.queryByLabelText('New table name')).toBeNull();
    expect(screen.queryByText("Rows that don't match")).toBeNull();
    await waitFor(() => expect(mockPreview.mock.calls.at(-1)?.[1].target_table_id).toBe('t2'));
    const params = mockPreview.mock.calls.at(-1)?.[1];
    expect(params.new_table_title).toBeUndefined();
    expect(params.unmatched).toBeUndefined();
  });

  it('sends delete_data when "Delete data" is chosen', async () => {
    renderModal();
    await chooseOtherTable();
    fireEvent.click(screen.getByLabelText(/Delete data/));
    await waitFor(() => expect(mockPreview.mock.calls.at(-1)?.[1].delete_data).toBe(true));
  });

  it('shows the first error from the server in one red line and keeps the button disabled', async () => {
    mockPreview.mockResolvedValue(preview({ errors: ['“Customers 2026” has 2 rows with the same value.', 'second'] }));
    renderModal();
    await chooseOtherTable();
    expect((await screen.findByRole('alert')).textContent).toBe('“Customers 2026” has 2 rows with the same value. (and 1 more)');
    expect((screen.getByRole('button', { name: 'Merge Tables' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows warnings in the amber strip, without a checkbox', async () => {
    mockPreview.mockResolvedValue(preview({ warnings: ['Link, lookup and formula columns (Orders) of “Customers 2026” are not merged.'] }));
    renderModal();
    await chooseOtherTable();
    expect(await screen.findByText(/item will change|items will change/)).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /understand/i })).toBeNull();
  });

  it('opens the merged table straight away: the new table, or the table it was merged into', async () => {
    const onOpenTable = vi.fn();
    const onClose = vi.fn();
    const onMerge = vi.fn();
    renderModal({ onOpenTable, onMerge, onClose });
    await chooseOtherTable();
    const button = screen.getByRole('button', { name: 'Merge Tables' }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(onOpenTable).toHaveBeenCalledWith('n1'));
    expect(onClose).toHaveBeenCalled();
    expect(onMerge).toHaveBeenCalled();
    expect(screen.queryByText('Merged')).toBeNull();
  });

  describe('the name of the new table', () => {
    const TAKEN = 'A table with this name already exists.';
    const nameInput = () => screen.getByLabelText('New table name') as HTMLInputElement;
    const type = (value: string) => fireEvent.change(nameInput(), { target: { value } });
    const button = () => screen.getByRole('button', { name: 'Merge Tables' }) as HTMLButtonElement;

    const ready = async () => {
      await chooseOtherTable();
      await waitFor(() => expect(button().disabled).toBe(false));
    };

    it('is suggested by the server, with the limit and the counter of Create Table', async () => {
      renderModal();
      await waitFor(() => expect(nameInput().value).toBe('Customers – merged 1'));
      expect(mockName).toHaveBeenCalledTimes(1);
      expect(mockName.mock.calls[0][1].new_table_title).toBeUndefined();
      expect(nameInput().maxLength).toBe(50);
      expect(screen.getByText('20/50 characters')).toBeTruthy();
    });

    it('is checked by the server when typed, without asking for the data preview again', async () => {
      renderModal();
      await ready();
      const before = mockPreview.mock.calls.length;
      mockName.mockResolvedValue(nameAnswer('Sales', [TAKEN]));
      type('Sales');
      expect(button().disabled).toBe(true);
      expect((await screen.findByText(TAKEN)).getAttribute('role')).toBe('alert');
      expect(mockName.mock.calls.at(-1)?.[1]).toMatchObject({ name_only: true, new_table_title: 'Sales' });
      expect(button().disabled).toBe(true);

      mockName.mockResolvedValue(nameAnswer('Leads'));
      type('Leads');
      expect(screen.queryByText(TAKEN)).toBeNull();
      await waitFor(() => expect(button().disabled).toBe(false));
      expect(mockPreview.mock.calls.length).toBe(before);
      fireEvent.click(button());
      await waitFor(() => expect(mockMerge).toHaveBeenCalled());
      expect(mockMerge.mock.calls[0][1].new_table_title).toBe('Leads');
    });

    it('is not sent when it is the suggested one, so the server can use the next free number', async () => {
      renderModal();
      await ready();
      fireEvent.click(button());
      await waitFor(() => expect(mockMerge).toHaveBeenCalled());
      expect(mockMerge.mock.calls[0][1].new_table_title).toBeUndefined();
    });

    it('cannot be empty', async () => {
      renderModal();
      await ready();
      type('  ');
      expect(screen.getByText('Enter a name for the new table.')).toBeTruthy();
      expect(button().disabled).toBe(true);
    });

    it('shows the error under the field when a typed name was taken before the click', async () => {
      mockMerge.mockRejectedValue({ details: JSON.stringify([TAKEN]) });
      renderModal();
      await ready();
      type('Leads');
      await waitFor(() => expect(button().disabled).toBe(false));
      fireEvent.click(button());
      await waitFor(() => expect(nameInput().getAttribute('aria-invalid')).toBe('true'));
      expect(nameInput().value).toBe('Leads');
      expect(button().disabled).toBe(true);
    });

    it('ignores a late answer about an earlier name', async () => {
      renderModal();
      await ready();
      let answerFirst: (v: unknown) => void = () => {};
      mockName.mockImplementationOnce(() => new Promise((resolve) => { answerFirst = resolve; }));
      type('Sales');
      await waitFor(() => expect(mockName.mock.calls.at(-1)?.[1].new_table_title).toBe('Sales'));
      type('Leads');
      await waitFor(() => expect(button().disabled).toBe(false));
      await act(async () => { answerFirst(nameAnswer('Sales', [TAKEN])); });
      expect(screen.queryByText(TAKEN)).toBeNull();
      expect(button().disabled).toBe(false);
    });
  });
});
