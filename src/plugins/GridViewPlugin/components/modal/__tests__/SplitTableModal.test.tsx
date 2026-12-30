import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../../../components/common/Toast';
import { SplitTableModal, toFilterCondition } from '../SplitTableModal';

const mockPreview = vi.fn();
// The previews that only ask about the name of the new table
const mockName = vi.fn();
const nameAnswer = (title: string, errors: string[] = []) => ({ data: { new_table: { title, sample_rows: [], columns: [] }, errors, warnings: [] } });
const mockSplit = vi.fn();

vi.mock('../../../../../service/clientService', () => ({
  previewSplitTableService: (...args: any[]) => (args[1].name_only ? mockName(...args) : mockPreview(...args)),
  splitTableService: (...args: unknown[]) => mockSplit(...args),
}));

const tableData = {
  model: { id: 'm1', base_id: 'b1', title: 'Customers' },
  columns: [
    { id: 'c0', title: 'Name', uidt: 'text', order_index: 1, system: false },
    { id: 'c1', title: 'Status', uidt: 'select', order_index: 2, system: false, meta: { options: [{ title: 'Active' }, { title: 'Churned' }] } },
    { id: 'c2', title: 'Phone', uidt: 'text', order_index: 3, system: false },
    { id: 'sys', title: 'Id', uidt: 'number', order_index: 0, system: true },
  ],
  records: [],
};

const preview = (over: Record<string, unknown> = {}) => ({
  data: {
    total_rows: 6,
    matched_rows: 2,
    new_table: { title: 'Customers – split', column_count: 3, row_count: 2, columns: [{ id: 'c0', title: 'Name', uidt: 'text' }], sample_rows: [{ c0: 'Ravi' }] },
    errors: [],
    warnings: ['2 rows will be removed from “Customers” and added to “Customers – split”.'],
    ...over,
  },
});

const renderModal = (onSplit = vi.fn()) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <SplitTableModal isOpen onClose={vi.fn()} tableData={tableData as any} onSplit={onSplit} />
      </ToastProvider>
    </QueryClientProvider>,
  );

describe('SplitTableModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPreview.mockResolvedValue(preview());
    mockName.mockResolvedValue(nameAnswer('Customers – split 1'));
    mockSplit.mockResolvedValue({ data: { count: 2, new_table: { model: { title: 'Customers – split' } } } });
  });

  it('starts on Split by rows with the button disabled until the filter has a value', () => {
    renderModal();
    expect(screen.getByText('Split by')).toBeTruthy();
    expect((screen.getByLabelText('Rows') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('button', { name: 'Split Table' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('starts with the blank filter row of the table view, and picking a field makes the first condition', () => {
    renderModal();
    expect(screen.getByTestId('export-filter-blank-row')).toBeTruthy();
    fireEvent.click(screen.getByText('Select field'));
    fireEvent.click(within(screen.getByTestId('export-filter-field-options-blank')).getByText('Name'));
    expect(screen.queryByTestId('export-filter-blank-row')).toBeNull();
    expect(screen.getByLabelText('Operator')).toBeTruthy();
  });

  it('offers date, time, phone number and user fields in the filter, and no link', () => {
    const extra = [['Due', 'date'], ['At', 'time'], ['Mobile', 'phoneNumber'], ['Owner', 'user'], ['Orders', 'links']]
      .map(([title, uidt], i) => ({ id: `x${i}`, title, uidt, order_index: 10 + i, system: false }));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <SplitTableModal isOpen onClose={vi.fn()} tableData={{ ...tableData, columns: [...tableData.columns, ...extra] } as any} onSplit={vi.fn()} />
        </ToastProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByText('Select field'));
    const menu = within(screen.getByTestId('export-filter-field-options-blank'));
    for (const title of ['Due', 'At', 'Mobile', 'Owner']) expect(menu.getByText(title)).toBeTruthy();
    expect(menu.queryByText('Orders')).toBeNull();
  });

  it('sends a filter value with the spaces it was typed with', () => {
    expect(toFilterCondition({ column: 'c0', operator: 'is equal', value: ' abc ' }, 0)).toEqual({ column: 'c0', operator: 'is equal', value: ' abc ' });
    expect(toFilterCondition({ column: 'c0', operator: 'is empty', value: ' abc ' }, 0).value).toBe('');
  });

  it('uses the table view filter and previews the new table', async () => {
    renderModal();
    fireEvent.click(screen.getByText('Add filter'));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'Ravi' } });
    await waitFor(() => expect(mockPreview).toHaveBeenCalled());
    const [tableId, params] = mockPreview.mock.calls.at(-1)!;
    expect(tableId).toBe('m1');
    expect(params).toMatchObject({ kind: 'rows', filter: { conditions: [{ column: 'c0', operator: 'is equal', value: 'Ravi' }] } });
    expect(await screen.findByText(/items? will change|item will change/)).toBeTruthy();
  });

  it('splits and shows the result', async () => {
    const onSplit = vi.fn();
    renderModal(onSplit);
    fireEvent.click(screen.getByText('Add filter'));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'Ravi' } });
    const button = screen.getByRole('button', { name: 'Split Table' }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(mockSplit).toHaveBeenCalled());
    expect(await screen.findByText(/2 rows split off/)).toBeTruthy();
    expect(onSplit).toHaveBeenCalled();
  });

  it('keeps the data in the existing table by default, listed before Remove', () => {
    renderModal();
    const radios = screen.getAllByRole('radio', { name: /(Keep in|Remove from)/ }) as HTMLInputElement[];
    expect(radios[0].labels?.[0].textContent).toMatch(/Keep in/);
    expect(radios[0].checked).toBe(true);
    expect(radios[1].checked).toBe(false);
  });

  it('lists columns with the display column disabled, and warns (no tick) when no data is included', async () => {
    mockPreview.mockResolvedValue(preview({ warnings: ['All data of the columns (Phone) will be lost: the values are deleted.'] }));
    renderModal();
    fireEvent.click(screen.getByLabelText('Columns'));
    fireEvent.click(screen.getByLabelText(/Remove from/));
    const display = screen.getByLabelText(/Name/) as HTMLInputElement;
    expect(display.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Phone'));
    fireEvent.click(screen.getByLabelText(/Don’t include data/));
    expect(await screen.findByText(/items? will change|item will change/)).toBeTruthy();
    expect(screen.queryByLabelText('I understand the values will be lost')).toBeNull();
    const button = screen.getByRole('button', { name: 'Split Table' }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
  });

  it('shows the first error from the server in one red line', async () => {
    mockPreview.mockResolvedValue(preview({ errors: ['No rows match this filter.'], warnings: [] }));
    renderModal();
    fireEvent.click(screen.getByText('Add filter'));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'Ravi' } });
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'No rows match this filter.');
  });

  describe('the name of the new table', () => {
    const TAKEN = 'A table with this name already exists.';
    const nameInput = () => screen.getByLabelText('New table name') as HTMLInputElement;
    const type = (value: string) => fireEvent.change(nameInput(), { target: { value } });
    const button = () => screen.getByRole('button', { name: 'Split Table' }) as HTMLButtonElement;

    const ready = async () => {
      fireEvent.click(screen.getByText('Add filter'));
      fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'Ravi' } });
      await waitFor(() => expect(button().disabled).toBe(false));
    };

    it('is suggested by the server, with the limit and the counter of Create Table', async () => {
      renderModal();
      await waitFor(() => expect(nameInput().value).toBe('Customers – split 1'));
      expect(mockName).toHaveBeenCalledTimes(1);
      expect(mockName.mock.calls[0][1].new_table_title).toBeUndefined();
      expect(nameInput().maxLength).toBe(50);
      expect(screen.getByText('19/50 characters')).toBeTruthy();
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
      await waitFor(() => expect(mockSplit).toHaveBeenCalled());
      expect(mockSplit.mock.calls[0][1].new_table_title).toBe('Leads');
    });

    it('is not sent when it is the suggested one, so the server can use the next free number', async () => {
      renderModal();
      await ready();
      fireEvent.click(button());
      await waitFor(() => expect(mockSplit).toHaveBeenCalled());
      expect(mockSplit.mock.calls[0][1].new_table_title).toBeUndefined();
    });

    it('cannot be empty', async () => {
      renderModal();
      await ready();
      type('  ');
      expect(screen.getByText('Enter a name for the new table.')).toBeTruthy();
      expect(button().disabled).toBe(true);
    });

    it('shows the error under the field when a typed name was taken before the click', async () => {
      mockSplit.mockRejectedValue({ details: JSON.stringify([TAKEN]) });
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
