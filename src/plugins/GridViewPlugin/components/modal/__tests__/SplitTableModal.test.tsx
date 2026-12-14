import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../../../components/common/Toast';
import { SplitTableModal } from '../SplitTableModal';

const mockPreview = vi.fn();
const mockSplit = vi.fn();

vi.mock('../../../../../service/clientService', () => ({
  previewSplitTableService: (...args: unknown[]) => mockPreview(...args),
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

  it('lists columns with the display column disabled, and needs a tick when no data is included', async () => {
    mockPreview.mockResolvedValue(preview({ warnings: ['The values of these columns are deleted.'] }));
    renderModal();
    fireEvent.click(screen.getByLabelText('Columns'));
    fireEvent.click(screen.getByLabelText(/Remove from/));
    const display = screen.getByLabelText(/Name/) as HTMLInputElement;
    expect(display.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Phone'));
    fireEvent.click(screen.getByLabelText(/Don’t include data/));
    const button = screen.getByRole('button', { name: 'Split Table' }) as HTMLButtonElement;
    expect(await screen.findByLabelText('I understand the values will be lost')).toBeTruthy();
    expect(button.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('I understand the values will be lost'));
    await waitFor(() => expect(button.disabled).toBe(false));
  });

  it('shows the first error from the server in one red line', async () => {
    mockPreview.mockResolvedValue(preview({ errors: ['No rows match this filter.'], warnings: [] }));
    renderModal();
    fireEvent.click(screen.getByText('Add filter'));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'Ravi' } });
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'No rows match this filter.');
  });
});
