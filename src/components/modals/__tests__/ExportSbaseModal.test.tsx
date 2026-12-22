import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { deps } = vi.hoisted(() => ({ deps: vi.fn() }));
vi.mock('../../../service/clientService', () => ({ getTablesByBaseIdService: vi.fn() }));
vi.mock('../../../service/baseExportService', () => ({ getExportDependencies: deps }));

import { ExportSbaseModal } from '../ExportSbaseModal';

const base = { id: 'b1', title: 'Sales CRM' };

const open = async (format?: 'sbase' | 'csv' | 'xlsx') => {
  const onExport = vi.fn();
  render(<ExportSbaseModal isOpen base={base} onClose={() => {}} onExport={onExport} format={format} />);
  await screen.findByText('Customers');
  return onExport;
};

describe('ExportSbaseModal in csv format', () => {
  beforeEach(() => {
    deps.mockReset();
    deps.mockResolvedValue({
      tables: [{ id: 't1', title: 'Customers', fields: [] }, { id: 't2', title: 'Orders', fields: [] }],
      dependencies: [{ table_id: 't2', table_title: 'Orders', depends_on_id: 't1', depends_on_title: 'Customers', kind: 'trigger', item: 'on_insert' }],
    });
  });

  it('shows the delimiter choice and the UTF-8 encoding, and no triggers or system columns', async () => {
    await open('csv');
    // the word "Delimiter" is not shown; the separator is a radio group, visible without any toggle
    expect(screen.queryByText(/delimiter/i)).toBeNull();
    expect(screen.getByRole('radiogroup')).toBeTruthy();
    for (const label of [/Comma \( , \)/, /Semicolon \( ; \)/, /Tab \( \\t \)/, /Pipe \( \| \)/]) {
      expect(screen.getByRole('radio', { name: label })).toBeTruthy();
    }
    expect((screen.getByRole('radio', { name: /Comma/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText('UTF-8')).toBeTruthy();
    expect(screen.queryByText(/Export triggers and functions/)).toBeNull();
    expect(screen.queryByText(/Export system columns/)).toBeNull();
    expect(screen.getByText('Export CSV')).toBeTruthy();
  });

  it('exports with the chosen delimiter and without automations or system columns', async () => {
    const onExport = await open('csv');
    fireEvent.click(screen.getByRole('radio', { name: /Pipe/ }));
    expect((screen.getByRole('radio', { name: /Pipe/ }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByText('Export CSV'));
    expect(onExport).toHaveBeenCalledWith(expect.objectContaining({
      format: 'csv', delimiter: 'pipe', includeData: true, includeAutomations: false, includeSystemColumns: false,
    }));
  });

  it('puts the descriptions of the csv options behind an info icon', async () => {
    await open('csv');
    for (const name of [/About column separator/, /About encoding/, /About data/, /About attachments/]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    // a description shows only for the icon that is hovered or focused
    expect(screen.queryByRole('tooltip')).toBeNull();
    const icon = screen.getByRole('button', { name: /About data/ });
    fireEvent.mouseEnter(icon.parentElement as HTMLElement);
    expect(screen.getAllByRole('tooltip')).toHaveLength(1);
    expect(screen.getByRole('tooltip').textContent).toMatch(/Turn off to export headers only/);
    fireEvent.mouseLeave(icon.parentElement as HTMLElement);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(screen.getByRole('button', { name: /About encoding/ }));
    expect(screen.getByRole('tooltip').textContent).toMatch(/UTF-8/);
  });

  it('does not warn that a trigger would be left out, because a csv has none', async () => {
    await open('csv');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('ExportSbaseModal in the default (sbase) format', () => {
  beforeEach(() => {
    deps.mockReset();
    deps.mockResolvedValue({ tables: [{ id: 't1', title: 'Customers', fields: [] }], dependencies: [] });
  });

  it('keeps triggers and system columns, has no delimiter, and exports as sbase', async () => {
    const onExport = await open();
    expect(screen.getByText(/Export triggers and functions/)).toBeTruthy();
    expect(screen.getByText(/Export system columns/)).toBeTruthy();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.click(screen.getByText('Export Base'));
    await waitFor(() => expect(onExport).toHaveBeenCalled());
    expect(onExport.mock.calls[0][0]).toMatchObject({ format: 'sbase', delimiter: undefined });
  });

  it('puts the descriptions of the options behind an info icon', async () => {
    await open();
    for (const name of [/About data/, /About attachments/, /About triggers and functions/, /About system columns/]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(screen.getByRole('button', { name: /About system columns/ }));
    expect(screen.getByRole('tooltip').textContent).toContain('Adds id, dates and users. Needs Data.');
  });
});

describe('ExportSbaseModal row filter', () => {
  beforeEach(() => deps.mockReset());

  const filterAndExport = async (fields: unknown[], value: string) => {
    deps.mockResolvedValue({ tables: [{ id: 't1', title: 'Customers', fields }], dependencies: [] });
    const onExport = await open();
    // opening an empty filter starts it with a condition on the first field
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    // both fields here are filtered as numbers, so the value is a number input
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Value' }), { target: { value } });
    fireEvent.click(screen.getByText('Export Base'));
    await waitFor(() => expect(onExport).toHaveBeenCalled());
    return onExport.mock.calls[0][0];
  };

  it('starts the filter of a lookup with the operator and control of the field it shows', async () => {
    const payload = await filterAndExport([{ id: 'f1', title: 'Score', uidt: 'lookup', lookup_type: 'percent', lookup_of: 'Orders.Score' }], '50');
    expect(payload.filters).toEqual({ t1: [{ column: 'f1', operator: 'is equal', value: '50' }] });
  });

  it('starts the filter of any other field with the operator of its own type', async () => {
    const payload = await filterAndExport([{ id: 'f2', title: 'Age', uidt: 'number' }], '30');
    expect(payload.filters).toEqual({ t1: [{ column: 'f2', operator: 'is equal', value: '30' }] });
  });
});

describe('ExportSbaseModal in xlsx format', () => {
  beforeEach(() => {
    deps.mockReset();
    deps.mockResolvedValue({
      tables: [{ id: 't1', title: 'Customers', fields: [] }, { id: 't2', title: 'Orders', fields: [] }],
      dependencies: [{ table_id: 't2', table_title: 'Orders', depends_on_id: 't1', depends_on_title: 'Customers', kind: 'trigger', item: 'on_insert' }],
    });
  });

  it('has no delimiter, triggers or system columns, and says Excel', async () => {
    await open('xlsx');
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByText(/Export triggers and functions/)).toBeNull();
    expect(screen.queryByText(/Export system columns/)).toBeNull();
    expect(screen.getByText('Export Excel')).toBeTruthy();
    expect(screen.getByText('Export attachments')).toBeTruthy();
  });

  it('exports with format xlsx, no delimiter, and without automations or system columns', async () => {
    const onExport = await open('xlsx');
    fireEvent.click(screen.getByText('Export Excel'));
    expect(onExport).toHaveBeenCalledWith(expect.objectContaining({
      format: 'xlsx', delimiter: undefined, includeData: true, includeAutomations: false, includeSystemColumns: false,
    }));
  });
});
