import { describe, it, expect, vi, beforeEach } from 'vitest';
import shared from '../importer/__tests__/sbase_selection.json';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';

const { importMock, toast } = vi.hoisted(() => ({
  importMock: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock('../../../service/baseExportService', () => ({ importBaseFromSbase: importMock }));
vi.mock('../../common/Toast', () => ({ useToast: () => toast }));
const { download } = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock('../importer/importDownload', () => ({ downloadTextContent: download, downloadLinkedFile: vi.fn() }));

const { streamMock, workbookMock } = vi.hoisted(() => ({ streamMock: vi.fn(), workbookMock: vi.fn() }));
vi.mock('../importer/importExcelPreview', () => ({ readWorkbookPreviews: workbookMock }));
vi.mock('../importer/importPreviewBuilder', async (orig) => ({
  ...(await orig<typeof import('../importer/importPreviewBuilder')>()),
  buildImportPreviewStreaming: streamMock,
}));

// A .zip is opened in the browser for its review; the tests give it the entries a zip would hold
const { zipMock } = vi.hoisted(() => ({ zipMock: vi.fn() }));
vi.mock('../importer/zipEntries', async (orig) => ({
  ...(await orig<typeof import('../importer/zipEntries')>()),
  openZipTables: zipMock,
}));

// A Sereni Base file is opened in the browser for its review; the tests give it a file with one table
const { sbaseMock } = vi.hoisted(() => ({ sbaseMock: vi.fn() }));
vi.mock('../importer/sbaseFile', async (orig) => ({
  ...(await orig<typeof import('../importer/sbaseFile')>()),
  openSbase: sbaseMock,
}));
const oneTableFile = () => ({
  doc: {
    base: { title: 'Shop' },
    schema: { tables: [{ key: 't_a', title: 'A', fields: [{ key: 'f_a', title: 'A', uidt: 'text' }] }] },
    data: { row_counts: { t_a: 1 }, tables: { t_a: { rows: [{ _rid: 'r1', values: { f_a: 'x' } }] } } },
  },
  zipNames: new Set<string>(),
});

import { ImportSbaseModal } from '../ImportSbaseModal';
import { JOBS_FLY_EVENT, claimFinishedJobs, clearTrackedJobs } from '../../../service/jobsEvents';

type Resolve = (job: unknown) => void;
const resolvers: Resolve[] = [];

// A Sereni Base file is reviewed first: Next, then Import Base (the other formats go straight to Import Base)
const pickAndStart = async (container: HTMLElement, name = 'a.sbase.zip') => {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], name)] } }); });
  const next = screen.queryByText('Next');
  if (next) {
    fireEvent.click(next);
    await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
  }
  fireEvent.click(screen.getByText('Import Base'));
};

const onePreview = { columns: [{ key: 'a', label: 'a', sampleValue: '1', inferredFieldType: 'text', inferredDefaultValue: '' }], rows: [{ a: '1' }], totalRows: 1 };

beforeEach(() => {
  sbaseMock.mockReset();
  sbaseMock.mockImplementation(async () => oneTableFile());
  // by default a zip holds one table file (one workbook for xlsx), which reads as a one-column table
  zipMock.mockReset();
  zipMock.mockImplementation(async (_zip: File, kind: string) => {
    const name = kind === 'xlsx' ? 'book.xlsx' : kind === 'json' ? 'a.json' : 'a.csv';
    return { names: [name], open: async () => new File([kind === 'json' ? '[{"a":1}]' : 'a\n1'], name) };
  });
  streamMock.mockImplementation(async () => onePreview);
  workbookMock.mockResolvedValue([{ name: 'Sheet1', preview: onePreview }]);
});

// A .zip of a csv, xlsx or json import has a review: Next, then Import Base
const pickZipAndStart = async (container: HTMLElement, name: string) => {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], name)] } }); });
  fireEvent.click(screen.getByText('Next'));
  await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByText('Import Base'));
};

describe('ImportSbaseModal runs imports in the background', () => {
  beforeEach(() => {
    resolvers.length = 0;
    importMock.mockReset();
    toast.success.mockReset();
    toast.error.mockReset();
    importMock.mockImplementation(() => new Promise((resolve) => resolvers.push(resolve)));
  });

  const open = (onImported = vi.fn()) => {
    const utils = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={onImported} />);
    return { ...utils, onImported };
  };

  it('shows the background message while an import runs', async () => {
    const { container } = open();
    await pickAndStart(container);
    expect(screen.getByText('The import is running in the background.')).toBeTruthy();
    expect(screen.queryByText('Cancel')).toBeNull();
  });

  it('closing a running import gives a fresh form, so another import can be started', async () => {
    const onClose = vi.fn();
    const { container, rerender } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={onClose} onImported={vi.fn()} />);
    await pickAndStart(container);
    fireEvent.click(screen.getByLabelText('Minimize'));
    expect(onClose).toHaveBeenCalled();

    // the parent hides the dialog and shows it again for the next import
    rerender(<ImportSbaseModal isOpen={false} workspaceId="ws" onClose={onClose} onImported={vi.fn()} />);
    rerender(<ImportSbaseModal isOpen workspaceId="ws" onClose={onClose} onImported={vi.fn()} />);
    expect(screen.queryByText('The import is running in the background.')).toBeNull();
    expect(screen.getByText('Name of Base')).toBeTruthy();

    // a second import starts while the first is still running
    await pickAndStart(container, 'b.sbase.zip');
    expect(importMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText('The import is running in the background.')).toBeTruthy();
  });

  it('an import that was closed still reports its result with a message and refreshes the list', async () => {
    const { container, rerender, onImported } = open();
    await pickAndStart(container);
    fireEvent.click(screen.getByLabelText('Minimize'));
    rerender(<ImportSbaseModal isOpen={false} workspaceId="ws" onClose={vi.fn()} onImported={onImported} />);

    await act(async () => {
      resolvers[0]({ id: 'j1', status: 'completed', progress: 100, base_title: 'My copy' });
    });
    expect(toast.success).toHaveBeenCalledWith('“My copy” was imported.');
    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it('a closed import that fails is reported as an error', async () => {
    const { container, rerender } = open();
    await pickAndStart(container);
    fireEvent.click(screen.getByLabelText('Minimize'));
    rerender(<ImportSbaseModal isOpen={false} workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);

    await act(async () => {
      resolvers[0]({ id: 'j1', status: 'failed', progress: 10, error: 'the file is not valid' });
    });
    expect(toast.error).toHaveBeenCalledWith('Import failed: the file is not valid');
  });

  it('the result of a closed import never changes the dialog of the next one', async () => {
    const { container } = open();
    await pickAndStart(container);
    fireEvent.click(screen.getByLabelText('Minimize'));
    await pickAndStart(container, 'b.sbase.zip');
    // the first import finishes while the second is shown
    await act(async () => {
      resolvers[0]({ id: 'j1', status: 'completed', progress: 100, base_title: 'First' });
    });
    expect(screen.getByText('The import is running in the background.')).toBeTruthy();
    expect(screen.queryByText(/Created/)).toBeNull();
  });

  it('an import that is still open shows its own result', async () => {
    const { container } = open();
    await pickAndStart(container);
    await act(async () => {
      resolvers[0]({ id: 'j1', status: 'completed', progress: 100, base_title: 'Same' });
    });
    // the same popup as for a CSV import
    expect(screen.getByText('Data Imported Successfully')).toBeTruthy();
    expect(screen.getByText('Your import is complete for "Same".')).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('the success popup shows what was created and the Data Quality counts, and Okay closes it', async () => {
    const onClose = vi.fn();
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={onClose} onImported={vi.fn()} />);
    await pickAndStart(container);
    await act(async () => {
      resolvers[0]({
        id: 'j1', status: 'completed', progress: 100, base_title: 'Sales',
        result: { tables: 3, fields: 20, views: 5, rows: 1200, attachments: 4, warnings: ['cover image was not imported'] },
      });
    });
    for (const label of ['Tables', 'Fields', 'Views', 'Rows']) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText('1,200')).toBeTruthy();
    // the same Data Quality section as the import of a table from a CSV, with a line for the warnings
    expect(screen.getByText('Data Quality')).toBeTruthy();
    expect(screen.getByText('0 rows with errors')).toBeTruthy();
    expect(screen.getByText('1 warning')).toBeTruthy();
    expect(screen.queryByText('Files')).toBeNull();
    expect(screen.queryByText('cover image was not imported')).toBeNull();
    // no log came with the job, so there is nothing to view
    expect(screen.queryByText('View data import log')).toBeNull();
    fireEvent.click(screen.getByText('Okay'));
    expect(onClose).toHaveBeenCalled();
  });

  describe('a name that is already used', () => {
    const bases = [{ id: 'b1', title: 'Sales CRM' }];

    const typeName = async (container: HTMLElement, value: string) => {
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;
      await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], 'a.sbase.zip')] } }); });
      fireEvent.change(screen.getByLabelText('Name of Base'), { target: { value } });
    };

    it('shows an error and cannot import while the name is used (case does not matter)', async () => {
      const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" existingBases={bases} onClose={vi.fn()} onImported={vi.fn()} />);
      await typeName(container, 'sales crm');
      expect(screen.getByRole('alert').textContent).toBe('Base name already exists');
      const button = screen.getByText('Next') as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      fireEvent.click(button);
      expect(importMock).not.toHaveBeenCalled();
    });

    it('a free name has no error and can be imported', async () => {
      const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" existingBases={bases} onClose={vi.fn()} onImported={vi.fn()} />);
      await typeName(container, 'Sales CRM 2');
      expect(screen.queryByRole('alert')).toBeNull();
      fireEvent.click(screen.getByText('Next'));
      await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(screen.getByText('Import Base'));
      expect(importMock).toHaveBeenCalledTimes(1);
    });

    it('an empty name is fine: the name in the file is used', async () => {
      const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" existingBases={bases} onClose={vi.fn()} onImported={vi.fn()} />);
      await typeName(container, '   ');
      expect(screen.queryByRole('alert')).toBeNull();
      expect((screen.getByText('Next') as HTMLButtonElement).disabled).toBe(false);
    });
  });
});

describe('ImportSbaseModal in xlsx format', () => {
  beforeEach(() => {
    importMock.mockReset();
    importMock.mockImplementation(() => new Promise(() => {}));
  });

  it('says it imports a workbook, and hides triggers and system columns', async () => {
    render(<ImportSbaseModal isOpen workspaceId="ws" format="xlsx" onClose={vi.fn()} onImported={vi.fn()} />);
    expect(screen.getByText('Import Sereni Base Excel')).toBeTruthy();
    expect(screen.getByText('Create a new base from an .xlsx file or a .zip of it.')).toBeTruthy();
    expect(screen.queryByText('Import triggers and functions')).toBeNull();
    expect(screen.queryByText('Import system columns')).toBeNull();
  });

  it('takes an .xlsx or a .zip; a .zip is reviewed, then sent with format xlsx without automations or system columns', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="xlsx" onClose={vi.fn()} onImported={vi.fn()} />);
    expect((container.querySelector('input[type="file"]') as HTMLInputElement).accept).toBe('.xlsx,.zip');
    await pickZipAndStart(container, 'Sales.xlsx.zip');
    expect(importMock).toHaveBeenCalledTimes(1);
    const [, file, options] = importMock.mock.calls[0];
    expect((file as File).name).toBe('Sales.xlsx.zip');
    expect(options).toMatchObject({ format: 'xlsx', includeData: true, includeAutomations: false, includeSystemColumns: false });
    // the sheet is keyed by its name
    expect(Object.keys(options.config.tables)).toEqual(['Sheet1']);
  });

  it('a loose .xlsx has Next (to review it) in place of Import Base', () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="xlsx" onClose={vi.fn()} onImported={vi.fn()} />);
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File(['x'], 'Sales.xlsx')] } });
    expect(screen.getByText('Next')).toBeTruthy();
    expect(screen.queryByText('Import Base')).toBeNull();
  });

  it('refuses any other file', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="xlsx" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickAndStart(container, 'Sales.csv');
    expect(screen.getByText('Only .xlsx or .zip files are supported.')).toBeTruthy();
    expect(importMock).not.toHaveBeenCalled();
  });

  it('an .xlsx is not a file of the other formats', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    await act(async () => { fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File(['x'], 'Sales.xlsx')] } }); });
    expect(screen.getByText('Only .zip files are supported.')).toBeTruthy();
    expect(importMock).not.toHaveBeenCalled();
  });
});

describe('ImportSbaseModal hands a minimized import to the Jobs panel', () => {
  beforeEach(() => {
    importMock.mockReset();
    clearTrackedJobs();
  });

  const open = () => render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);

  it('minimizing stops this dialog from asking for the job, and the Jobs panel follows it', async () => {
    let signal: AbortSignal | undefined;
    importMock.mockImplementation((_ws, _file, _opts, _progress, sig: AbortSignal, onStarted: (job: { id: string }) => void) => {
      signal = sig;
      onStarted({ id: 'job-1' });
      return new Promise(() => {});
    });
    const { container } = open();
    await pickAndStart(container, 'a.sbase.zip');
    expect(signal?.aborted).toBe(false);

    fireEvent.click(screen.getByLabelText('Minimize'));
    expect(signal?.aborted).toBe(true);
    const ended = claimFinishedJobs([{ id: 'job-1', status: 'completed' }]);
    expect(ended).toHaveLength(1);
    expect(ended[0].tracked).toMatchObject({ id: 'job-1', type: 'import', title: 'a.sbase.zip' });
  });

  it('minimizing before the server has started the job lets the upload go on, and hands the job over when it starts', async () => {
    let signal: AbortSignal | undefined;
    let started: ((job: { id: string }) => void) | undefined;
    importMock.mockImplementation((_ws, _file, _opts, _progress, sig: AbortSignal, onStarted: (job: { id: string }) => void) => {
      signal = sig;
      started = onStarted;
      return new Promise(() => {});
    });
    const { container } = open();
    await pickAndStart(container, 'a.sbase.zip');
    fireEvent.click(screen.getByLabelText('Minimize'));
    // no job yet: nothing is aborted, so the file is not lost
    expect(signal?.aborted).toBe(false);
    expect(claimFinishedJobs([{ id: 'job-2', status: 'completed' }])).toHaveLength(0);

    started?.({ id: 'job-2' });
    expect(signal?.aborted).toBe(true);
    expect(claimFinishedJobs([{ id: 'job-2', status: 'completed' }])).toHaveLength(1);
  });

  it('an import that is not minimized is followed by the dialog, which tells the result itself', async () => {
    importMock.mockResolvedValue({ id: 'j1', status: 'completed', progress: 100, base_title: 'Sales', result: { tables: 1 } });
    const { container } = open();
    await pickAndStart(container, 'a.sbase.zip');
    await screen.findByText('Data Imported Successfully');
    expect(claimFinishedJobs([{ id: 'j1', status: 'completed' }])).toHaveLength(0);
  });
});

describe('ImportSbaseModal in csv format', () => {
  beforeEach(() => {
    importMock.mockReset();
    importMock.mockImplementation(() => new Promise(() => {}));
  });

  it('says it imports a zip of CSV files, and hides triggers and system columns', async () => {
    render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    expect(screen.getByText('Import Sereni Base CSV')).toBeTruthy();
    expect(screen.getByText('Create a new base from a .zip of CSV files.')).toBeTruthy();
    expect(screen.getByText('Import table data')).toBeTruthy();
    expect(screen.getByText('Import attachment')).toBeTruthy();
    expect(screen.queryByText('Import triggers and functions')).toBeNull();
    expect(screen.queryByText('Import system columns')).toBeNull();
  });

  it('imports with format csv and without automations or system columns', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickZipAndStart(container, 'Sales.csv.zip');
    expect(importMock).toHaveBeenCalledTimes(1);
    const [workspace, file, options] = importMock.mock.calls[0];
    expect(workspace).toBe('ws');
    expect((file as File).name).toBe('Sales.csv.zip');
    expect(options).toMatchObject({ format: 'csv', includeData: true, includeAutomations: false, includeSystemColumns: false });
  });

  const pickMany = (container: HTMLElement, files: File[]) => {
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    return act(async () => {
      fireEvent.change(input, { target: { files } });
    });
  };

  it('takes several csv files, lists them, and offers Next (a zip still has Import Base)', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickMany(container, [new File(['Name\nA\n'], 'a.csv'), new File(['No\n1\n'], 'b.csv')]);
    await waitFor(() => expect(screen.getByText('b.csv')).toBeTruthy());
    expect(screen.getByText('a.csv')).toBeTruthy();
    expect(screen.getByText(/2 files/)).toBeTruthy();
    expect(screen.getByText('Leave empty to use “Imported CSV”.')).toBeTruthy();
    expect((screen.getByLabelText(/Import attachment/) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText('Next')).toBeTruthy();
    expect(screen.queryByText('Import Base')).toBeNull();
  });

  it('shows the size of each csv file and the total in KB, never as 0.0 MB', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickMany(container, [new File(['x'.repeat(410)], 'tiny.csv'), new File(['y'.repeat(4096)], 'small.csv')]);
    await waitFor(() => expect(screen.getByText('small.csv')).toBeTruthy());
    expect(screen.getByText('0.4 KB')).toBeTruthy();
    expect(screen.getByText('4.0 KB')).toBeTruthy();
    expect(screen.getByText(/2 files, 4\.4 KB in total/)).toBeTruthy();
    expect(screen.queryByText(/0\.0 MB/)).toBeNull();
  });

  it('refuses a file that is not a csv with a message naming it, and does not list it', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickMany(container, [new File(['x'], 'sheet.xlsx')]);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('sheet.xlsx is not a CSV file'));
    expect(screen.queryByLabelText('Chosen CSV files')).toBeNull();
    expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(true);
  });

  it('lets csv files replace a zip that was chosen first', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickMany(container, [new File(['x'], 'all.zip')]);
    expect(screen.getByText('all.zip')).toBeTruthy();
    await pickMany(container, [new File(['Name\nA\n'], 'names.csv')]);
    await waitFor(() => expect(screen.getByText('names.csv')).toBeTruthy());
    expect(screen.queryByText('all.zip')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['csv', 'xlsx', 'json'] as const)('turns Import attachment off while table data is off, in the %s format', (format) => {
    render(<ImportSbaseModal isOpen workspaceId="ws" format={format} onClose={vi.fn()} onImported={vi.fn()} />);
    const attachment = screen.getByLabelText(/Import attachment/) as HTMLInputElement;
    expect(attachment.disabled).toBe(false);
    fireEvent.click(screen.getByLabelText(/Import table data/));
    expect(attachment.disabled).toBe(true);
    expect(attachment.checked).toBe(false);
    fireEvent.click(screen.getByLabelText(/Import table data/));
    expect(attachment.disabled).toBe(false);
  });

  it('keeps Import attachment usable without table data for Sereni Base', async () => {
    render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    fireEvent.click(screen.getByLabelText(/Import table data/));
    expect((screen.getByLabelText(/Import attachment/) as HTMLInputElement).disabled).toBe(false);
  });

  it.each([
    ['csv', 'Sales 2026.csv.zip', 'Sales 2026'],
    ['xlsx', 'Budget.xlsx', 'Budget'],
    ['json', 'Orders.json.zip', 'Orders'],
  ] as const)('names the base after the %s file without its extension: %s', async (format, fileName, expected) => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format={format} onClose={vi.fn()} onImported={vi.fn()} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], fileName)] } }); });
    expect(screen.getByText(`Leave empty to use “${expected}”.`)).toBeTruthy();
  });

  it('names the base after the one csv file without .csv, and "Imported CSV" for several', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['Name\nA\n'], 'xyz.csv')] } }); });
    await waitFor(() => expect(screen.getByText('Leave empty to use “xyz”.')).toBeTruthy());
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['No\n1\n'], 'b.csv')] } }); });
    await waitFor(() => expect(screen.getByText('Leave empty to use “Imported CSV”.')).toBeTruthy());
  });

  it('removes a listed csv file', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickMany(container, [new File(['Name\nA\n'], 'a.csv'), new File(['No\n1\n'], 'b.csv')]);
    await waitFor(() => expect(screen.getByLabelText('Remove a.csv')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Remove a.csv'));
    expect(screen.queryByText('a.csv')).toBeNull();
    expect(screen.getByText('b.csv')).toBeTruthy();
  });

  it('puts the descriptions of the import options behind an info icon', async () => {
    render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    for (const name of [/About import table data/, /About import attachment/, /About import triggers and functions/, /About import system columns/]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(screen.getByRole('button', { name: /About import table data/ }));
    expect(screen.getByRole('tooltip').textContent).toContain('Off creates empty tables.');
  });

  it('the default dialog is unchanged: sbase, with triggers and system columns', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    expect(screen.getByText('Import Sereni Base')).toBeTruthy();
    expect(screen.getByText('Import triggers and functions')).toBeTruthy();
    expect(screen.getByText('Import system columns')).toBeTruthy();
    await pickAndStart(container);
    expect(importMock.mock.calls[0][2]).toMatchObject({ format: 'sbase' });
  });
});

describe('ImportSbaseModal shows what a csv import skipped', () => {
  const finished = (result: object) => ({ id: 'j1', status: 'completed', progress: 100, base_title: 'Shop', result });
  const startCsv = async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickZipAndStart(container, 'Shop.csv.zip');
  };

  beforeEach(() => {
    importMock.mockReset();
    download.mockReset();
  });

  it('is the Sereni Base popup, and offers the error log as a text file when rows were skipped', async () => {
    importMock.mockResolvedValue(finished({
      tables: 2, fields: 5, rows: 98, skipped_rows: 2, empty_rows: 3, duplicate_rows: 1,
      error_log: 'Import Issues Report\n[Error 1] Orders.csv, line 3\nReason: value out of range for type integer',
    }));
    await startCsv();

    expect(await screen.findByText('Data Imported Successfully')).toBeTruthy();
    for (const label of ['Tables', 'Fields', 'Views', 'Rows']) expect(screen.getByText(label)).toBeTruthy();
    // the Data Quality section of the import of a table from a CSV
    expect(screen.getByText('Data Quality')).toBeTruthy();
    expect(screen.getByText('2 rows with errors')).toBeTruthy();
    expect(screen.getByText('3 empty rows found')).toBeTruthy();
    expect(screen.getByText('1 duplicate rows found')).toBeTruthy();

    fireEvent.click(screen.getByText(/View data import log/));
    expect(download).toHaveBeenCalledTimes(1);
    expect(download.mock.calls[0][0]).toContain('Orders.csv, line 3');
    expect(download.mock.calls[0][1]).toMatch(/\.log$/);
  });

  it('a log with only warnings (no row was left out) still has the link', async () => {
    importMock.mockResolvedValue(finished({ tables: 1, fields: 2, rows: 5, warnings: ['a', 'b'], error_log: 'Import Issues Report\nWARNINGS:\n- a\n- b' }));
    await startCsv();
    expect(await screen.findByText('2 warnings')).toBeTruthy();
    fireEvent.click(screen.getByText(/View data import log/));
    expect(download.mock.calls[0][0]).toContain('WARNINGS:');
  });

  it('without an error there is no log and no notice', async () => {
    importMock.mockResolvedValue(finished({ tables: 1, fields: 2, rows: 5, empty_rows: 2, duplicate_rows: 1 }));
    await startCsv();
    expect(await screen.findByText('Data Imported Successfully')).toBeTruthy();
    expect(screen.getByText('0 rows with errors')).toBeTruthy();
    expect(screen.queryByText(/View data import log/)).toBeNull();
  });

  it('a Sereni Base import is as before', async () => {
    importMock.mockResolvedValue(finished({ tables: 1, fields: 2, rows: 5 }));
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickAndStart(container);
    expect(await screen.findByText('Data Imported Successfully')).toBeTruthy();
    expect(screen.queryByText(/not imported/)).toBeNull();
  });
});

describe('ImportSbaseModal in json format', () => {
  beforeEach(() => {
    importMock.mockReset();
    importMock.mockImplementation(() => new Promise(() => {}));
  });

  const open = () => render(<ImportSbaseModal isOpen workspaceId="ws" format="json" onClose={vi.fn()} onImported={vi.fn()} />);
  const pick = async (container: HTMLElement, files: File[]) => {
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    // reading the head of a file takes a moment (a FileReader), so wait for it
    await act(async () => { fireEvent.change(input, { target: { files } }); await new Promise((r) => setTimeout(r, 30)); });
  };
  const students = () => new File(['[{"name":"Ana","age":31},{"name":"Bob","age":"x"},{"name":"Ana","age":31}]'], 'students.json');
  const classes = () => new File(['{"title":"Maths","room":"A1"}'], 'classes.json');

  it('takes several .json files or one .zip, and says so', async () => {
    const { container } = open();
    expect((container.querySelector('input[type="file"]') as HTMLInputElement).accept).toBe('.json,.zip');
    expect((container.querySelector('input[type="file"]') as HTMLInputElement).multiple).toBe(true);
    expect(screen.getByText('Several .json files, or one .zip of .json files')).toBeTruthy();
    expect(screen.getByText('(max 25 MB in all)')).toBeTruthy();
  });

  it('a .zip is reviewed: Next, then Import Base sends the zip with format json and the settings of its table', async () => {
    const { container } = open();
    await pick(container, [new File(['x'], 'Sales.json.zip')]);
    fireEvent.click(screen.getByText('Next'));
    await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Import Base'));
    const [, file, options] = importMock.mock.calls[0];
    expect((file as File).name).toBe('Sales.json.zip');
    expect(options).toMatchObject({ format: 'json', includeData: true, includeAutomations: false, includeSystemColumns: false });
    // a json table is keyed by its file name without the extension
    expect(Object.keys(options.config.tables)).toEqual(['a']);
  });

  it('refuses a file that is not json, a mix with a zip, and says which', async () => {
    const { container } = open();
    await pick(container, [new File(['x'], 'Sales.xlsx')]);
    expect(screen.getByText('Sales.xlsx is not a JSON file. Only .json files or a .zip are supported.')).toBeTruthy();
    await pick(container, [students(), new File(['x'], 'all.zip')]);
    expect(screen.getByText('Choose either JSON files or one .zip, not both.')).toBeTruthy();
    expect(importMock).not.toHaveBeenCalled();
  });

  it('names the base after the one file, and "Imported JSON" for several', async () => {
    const { container } = open();
    await pick(container, [students()]);
    expect(screen.getByText('Leave empty to use “students”.')).toBeTruthy();
    await pick(container, [classes()]);
    expect(screen.getByText('Leave empty to use “Imported JSON”.')).toBeTruthy();
    expect(screen.getByLabelText('Chosen JSON files')).toBeTruthy();
  });

  it('Next reads every file and shows a tab per table, named after the file without .json', async () => {
    const { container } = open();
    await pick(container, [students(), classes()]);
    fireEvent.click(screen.getByText('Next'));
    expect(await screen.findByText('Review and clean your data')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    expect(screen.getByRole('tab', { name: /students/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /classes/ })).toBeTruthy();
    await screen.findByText(/2 columns detected/);
    expect(screen.getByText('Data preview')).toBeTruthy();
  });

  it('with one file the tab row is left out, and the review shows the table', async () => {
    const { container } = open();
    await pick(container, [students()]);
    fireEvent.click(screen.getByText('Next'));
    await screen.findByText(/2 columns detected/);
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.queryByText(/FILES \(1\)/)).toBeNull();
  });

  it('Import Base sends the files and the columns and switches chosen, under the table name of each file', async () => {
    const { container } = open();
    await pick(container, [students(), classes()]);
    fireEvent.click(screen.getByText('Next'));
    await screen.findByText(/2 columns detected/);
    fireEvent.click(screen.getByLabelText('Exclude age'));
    await waitFor(() => expect(screen.getByText(/1 columns selected for import/)).toBeTruthy());
    await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Import Base'));

    const [, files, options] = importMock.mock.calls[0];
    expect((files as File[]).map((f) => f.name)).toEqual(['students.json', 'classes.json']);
    expect(options.format).toBe('json');
    expect(options.config.tables.students.columns.map((c: { column_name: string }) => c.column_name)).toEqual(['name']);
    expect(options.config.tables.classes.columns).toHaveLength(2);
    expect(options.config.tables.students.settings).toBeDefined();
  });

  it('a file that is not valid JSON shows its error and blocks the import', async () => {
    const { container } = open();
    await pick(container, [new File(['[{"a":1},'], 'broken.json')]);
    fireEvent.click(screen.getByText('Next'));
    expect(await screen.findByText(/broken.json is not valid JSON/)).toBeTruthy();
    expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Back keeps the files, and removing a file leaves one table', async () => {
    const { container } = open();
    await pick(container, [students(), classes()]);
    fireEvent.click(screen.getByText('Next'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    fireEvent.click(screen.getByText('Back'));
    expect(screen.getByLabelText('Chosen JSON files')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Remove classes.json'));
    fireEvent.click(screen.getByText('Next'));
    await screen.findByText(/2 columns detected/);
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });

  it('a .json is not a file of the sbase format', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    await act(async () => { fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File(['x'], 'Customers.json')] } }); });
    expect(screen.getByText('Only .zip files are supported.')).toBeTruthy();
    expect(importMock).not.toHaveBeenCalled();
  });
});

describe('ImportSbaseModal when the import fails', () => {
  beforeEach(() => {
    importMock.mockReset();
    download.mockReset();
  });

  it('a file the server refuses at once shows the popup with one error, and the log is written in the browser', async () => {
    importMock.mockRejectedValue(Object.assign(new Error('the zip has no base.sbase.json'), {}));
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickAndStart(container, 'Sales.sbase.zip');

    expect(await screen.findByText('Import Failed')).toBeTruthy();
    expect(screen.getByText('Your import of "Sales.sbase.zip" did not finish.')).toBeTruthy();
    expect(screen.getByText('1 error')).toBeTruthy();
    expect(screen.getByText('the zip has no base.sbase.json')).toBeTruthy();
    expect(screen.getByText('0 rows imported')).toBeTruthy();

    fireEvent.click(screen.getByText(/View data import log/));
    expect(download).toHaveBeenCalledTimes(1);
    const [text, name] = download.mock.calls[0];
    expect(text).toContain('Import Issues Report');
    expect(text).toContain('Format: Sereni Base      File: Sales.sbase.zip');
    expect(text).toContain('ERROR:\nthe zip has no base.sbase.json');
    expect(name).toMatch(/\.log$/);
  });

  it('lists the first three problems and counts the rest, and the log has them all', async () => {
    const problems = ['p1', 'p2', 'p3', 'p4', 'p5'];
    importMock.mockRejectedValue(Object.assign(new Error('the base file is not valid'), { problems }));
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickZipAndStart(container, 'Shop.csv.zip');

    expect(await screen.findByText('5 errors')).toBeTruthy();
    for (const p of ['p1', 'p2', 'p3']) expect(screen.getByText(p)).toBeTruthy();
    expect(screen.queryByText('p4')).toBeNull();
    expect(screen.getByText('… 2 more (all of them are in the log)')).toBeTruthy();
    fireEvent.click(screen.getByText(/View data import log/));
    const text = download.mock.calls[0][0] as string;
    expect(text).toContain('Format: CSV      File: Shop.csv.zip');
    expect(text).toContain('PROBLEMS (5):');
    expect(text).toContain('5. p5');
  });

  it('a job that failed brings its own log, which is the one downloaded', async () => {
    importMock.mockResolvedValue({
      id: 'j1', status: 'failed', progress: 10, error: 'the base file is not valid',
      result: { problems: ['bad row'], error_log: 'LOG FROM THE SERVER' },
    });
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    await pickAndStart(container);
    expect(await screen.findByText('Import Failed')).toBeTruthy();
    expect(screen.getByText('1 error')).toBeTruthy();
    expect(screen.getByText('bad row')).toBeTruthy();
    fireEvent.click(screen.getByText(/View data import log/));
    expect(download.mock.calls[0][0]).toBe('LOG FROM THE SERVER');
  });

  it('Try again goes back to the review, and Close closes the dialog', async () => {
    importMock.mockRejectedValue(new Error('nope'));
    const onClose = vi.fn();
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={onClose} onImported={vi.fn()} />);
    await pickAndStart(container);
    await screen.findByText('Import Failed');

    fireEvent.click(screen.getByText('Try again'));
    // the review is shown again, with what was chosen, so the import can be fixed and tried again
    expect(screen.getByText('Review and clean your data')).toBeTruthy();
    fireEvent.click(screen.getByText('Import Base'));
    await screen.findByText('Import Failed');
    fireEvent.click(screen.getByText('Close'));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('ImportSbaseModal tells the Jobs icon when it is closed on a running import', () => {
  beforeEach(() => {
    importMock.mockReset();
    importMock.mockImplementation(() => new Promise(() => {}));
  });

  it('closing a running import sends the event; closing the picker does not', async () => {
    const flew = vi.fn();
    window.addEventListener(JOBS_FLY_EVENT, flew);
    try {
      const picker = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
      fireEvent.click(screen.getByText('Cancel'));
      expect(flew).not.toHaveBeenCalled();
      picker.unmount();

      const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
      await pickZipAndStart(container, 'sales.csv.zip');
      fireEvent.click(screen.getByLabelText('Minimize'));
      expect(flew).toHaveBeenCalledTimes(1);
      expect((flew.mock.calls[0][0] as CustomEvent).detail.kind).toBe('import');
    } finally {
      window.removeEventListener(JOBS_FLY_EVENT, flew);
    }
  });
});


describe('ImportSbaseModal reviews the loose csv files before importing', () => {
  const previewOf = (...labels: string[]) => ({
    columns: labels.map((label) => ({ key: label, label, sampleValue: '1', inferredFieldType: label === 'instructions' ? 'number' : 'text', inferredDefaultValue: label === 'instructions' ? '0' : '' })),
    rows: [Object.fromEntries(labels.map((l) => [l, 'v']))],
    totalRows: 1001,
  });

  beforeEach(() => {
    importMock.mockReset();
    streamMock.mockReset();
    importMock.mockImplementation(() => new Promise(() => {}));
    streamMock.mockImplementation(async (file: File) => (file.name === 'sources.csv' ? previewOf('id', 'instructions', 'method', 'setting') : previewOf('code', 'name')));
  });

  const open = () => render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);

  const toReview = async (files: File[]) => {
    const { container } = open();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files } }); });
    await waitFor(() => expect(screen.getByText('Next')).toBeTruthy());
    fireEvent.click(screen.getByText('Next'));
    return container;
  };

  const sources = () => new File(['id,instructions,method,setting\n1,2,3,4\n'], 'sources.csv');
  const other = () => new File(['code,name\nx,y\n'], 'other.csv');

  it('Next opens the review with a tab per file, the columns and the data, and reads every file in pieces', async () => {
    await toReview([sources(), other()]);
    expect(await screen.findByText('Review and clean your data')).toBeTruthy();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    await screen.findByText(/4 columns detected/);
    expect(screen.getByText('Data preview')).toBeTruthy();
    expect(streamMock).toHaveBeenCalledTimes(2);
    // the radio is not shown in the review
    expect(screen.queryByText('Single CSV file')).toBeNull();
  });

  it('Import Base sends only the columns that are checked, with their titles and types, per file', async () => {
    await toReview([sources(), other()]);
    await screen.findByText(/4 columns detected/);
    fireEvent.click(screen.getByLabelText('Exclude setting'));
    await waitFor(() => expect(screen.getByText(/3 columns selected for import/)).toBeTruthy());
    await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Import Base'));

    const [, files, options] = importMock.mock.calls[0];
    expect((files as File[]).map((f) => f.name)).toEqual(['sources.csv', 'other.csv']);
    expect(options.format).toBe('csv');
    const columns = options.config.tables['sources.csv'].columns;
    expect(columns.map((c: { column_name: string }) => c.column_name)).toEqual(['id', 'instructions', 'method']);
    const id = columns[0];
    expect(id).toMatchObject({ column_name: 'id', title: 'id (1)', uidt: 'text' });
    expect(columns[1]).toMatchObject({ column_name: 'instructions', uidt: 'number' });
    // the other file is sent with all its columns
    expect(options.config.tables['other.csv'].columns).toHaveLength(2);
  });

  it('sends the cleaning switches of the review: the same for every table while "All tables" is chosen', async () => {
    await toReview([sources(), other()]);
    await screen.findByText(/4 columns detected/);
    expect((screen.getByLabelText('Apply Cleanup Settings to All Tables') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByText('Trim extra spaces'));
    fireEvent.click(screen.getByText('Remove duplicate records'));
    await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Import Base'));

    const { tables } = importMock.mock.calls[0][2].config;
    const expected = { remove_duplicate_records: true, trim_extra_spaces: true, remove_empty_rows: false };
    expect(tables['sources.csv'].settings).toEqual(expected);
    expect(tables['other.csv'].settings).toEqual(expected);
  });

  it('with "Apply to all tables" turned off every table keeps its own switches', async () => {
    await toReview([sources(), other()]);
    await screen.findByText(/4 columns detected/);
    fireEvent.click(screen.getByText('Remove empty rows'));
    fireEvent.click(screen.getByLabelText('Apply Cleanup Settings to All Tables'));
    // the switches stay as they were for each file, and a change now is only for the file being looked at
    fireEvent.click(screen.getByText('Trim extra spaces'));
    fireEvent.click(screen.getAllByRole('tab')[1]);
    await screen.findByText(/2 columns detected/);
    await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Import Base'));

    const { tables } = importMock.mock.calls[0][2].config;
    expect(tables['sources.csv'].settings).toEqual({ remove_duplicate_records: false, trim_extra_spaces: true, remove_empty_rows: true });
    expect(tables['other.csv'].settings).toEqual({ remove_duplicate_records: false, trim_extra_spaces: false, remove_empty_rows: true });
  });

  it('does not import a file with no column checked, and says which file', async () => {
    await toReview([other()]);
    await screen.findByText(/2 columns detected/);
    fireEvent.click(screen.getByLabelText('Exclude code'));
    fireEvent.click(screen.getByLabelText('Exclude name'));
    fireEvent.click(screen.getByText('Import Base'));
    expect((await screen.findByRole('alert')).textContent).toContain('Please include at least one column of other.csv');
    expect(importMock).not.toHaveBeenCalled();
  });

  it('Import Base waits until every file has been read', async () => {
    let finish: (preview: unknown) => void = () => {};
    streamMock.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await toReview([sources()]);
    expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => finish(previewOf('id')));
    await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
  });

  it('a file that cannot be read shows its error and blocks the import', async () => {
    streamMock.mockRejectedValue(new Error('bad quote'));
    await toReview([sources()]);
    expect((await screen.findByRole('alert')).textContent).toContain('The file sources.csv cannot be read because bad quote');
    expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Back returns to the files with them kept, and Next again does not read them twice', async () => {
    await toReview([sources()]);
    await screen.findByText(/4 columns detected/);
    fireEvent.click(screen.getByText('Back'));
    expect(screen.getByText('sources.csv')).toBeTruthy();
    expect(screen.getByText('Name of Base')).toBeTruthy();
    fireEvent.click(screen.getByText('Next'));
    await screen.findByText(/4 columns detected/);
    expect(streamMock).toHaveBeenCalledTimes(1);
  });

  it('going Back builds a new dialog box instead of reusing the large one, so it does not shrink slowly', async () => {
    await toReview([sources()]);
    await screen.findByText(/4 columns detected/);
    const reviewBox = screen.getByRole('dialog', { name: 'Review and clean your data' });
    fireEvent.click(screen.getByText('Back'));
    const filesBox = screen.getByRole('dialog', { name: 'Import Sereni Base CSV' });
    expect(filesBox).not.toBe(reviewBox);
    expect(document.body.contains(reviewBox)).toBe(false);
  });

  it('lists every file inside a zip under it, an invalid one too, with no message, and a file can be removed', async () => {
    zipMock.mockImplementation(async () => ({
      names: ['broken_assessments.json', 'courses.json', 'learners.json'],
      open: async (name: string) => new File([name.startsWith('broken') ? '[{"score":' : '[{"a":1}]'], name),
    }));
    const { default: JSZip } = await import('jszip');
    const z = new JSZip();
    z.file('learners.json', '[{"a":1}]');
    z.file('courses.json', '[{"a":1}]');
    z.file('broken_assessments.json', '[{"score":');
    const zip = new File([(await z.generateAsync({ type: 'uint8array' })) as unknown as BlobPart], 'pkg.zip');
    render(<ImportSbaseModal isOpen workspaceId="ws" format="json" onClose={vi.fn()} onImported={vi.fn()} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [zip] } }); });
    await waitFor(() => expect(screen.getByText('learners.json')).toBeTruthy());
    // the invalid file is listed as well, and nothing is said about it here: the review tells its error
    expect(screen.getByText('broken_assessments.json')).toBeTruthy();
    expect(screen.getByText('courses.json')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/^3 files in the zip, /)).toBeTruthy();
    expect(screen.getByText('pkg.zip')).toBeTruthy();
    // the user removes it
    fireEvent.click(screen.getByLabelText('Remove broken_assessments.json'));
    await waitFor(() => expect(screen.queryByText('broken_assessments.json')).toBeNull());
    expect(screen.getByText(/^2 files in the zip, /)).toBeTruthy();
  });

  it('a zip is reviewed: a tab per .csv in it, keyed by its path, and the zip itself is sent', async () => {
    zipMock.mockImplementation(async () => ({
      names: ['tables/sources.csv', 'tables/other.csv'],
      open: async (name: string) => new File(['x'], name.split('/').pop() as string),
    }));
    const { container } = open();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], 'all.zip')] } }); });
    fireEvent.click(screen.getByText('Next'));
    await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByText('tables/sources.csv')).toBeTruthy();
    expect(screen.getByText('tables/other.csv')).toBeTruthy();
    fireEvent.click(screen.getByText('Import Base'));
    const [, files, options] = importMock.mock.calls[0];
    expect((files as File).name).toBe('all.zip');
    expect(Object.keys(options.config.tables).sort()).toEqual(['tables/other.csv', 'tables/sources.csv']);
  });

  it('a zip that cannot be imported is refused when it is chosen, with the reason', async () => {
    zipMock.mockRejectedValue(new Error('the zip has no .csv file'));
    const { container } = open();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], 'all.zip')] } }); });
    expect((await screen.findByRole('alert')).textContent).toBe('The file all.zip cannot be read because it does not contain a .csv file. Please select a different file.');
    expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(true);
    expect(importMock).not.toHaveBeenCalled();
  });
});

describe('ImportSbaseModal reviews the sheets of an .xlsx workbook before importing', () => {
  const previewOf = (...labels: string[]) => ({
    columns: labels.map((label) => ({ key: label, label, sampleValue: '1', inferredFieldType: label === 'age' ? 'number' : 'text', inferredDefaultValue: label === 'age' ? '0' : '' })),
    rows: [Object.fromEntries(labels.map((l) => [l, 'v']))],
    totalRows: 3,
  });

  beforeEach(() => {
    importMock.mockReset();
    workbookMock.mockReset();
    importMock.mockImplementation(() => new Promise(() => {}));
    workbookMock.mockResolvedValue([
      { name: 'Students', preview: previewOf('name', 'age', 'city') },
      { name: 'Sources', preview: previewOf('id', 'note') },
    ]);
  });

  const toReview = async (name = 'Sales.xlsx') => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="xlsx" onClose={vi.fn()} onImported={vi.fn()} />);
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File(['x'], name)] } });
    fireEvent.click(screen.getByText('Next'));
    return container;
  };

  it('Next reads the workbook and shows a tab per sheet, with the sheets named SHEETS', async () => {
    await toReview();
    expect(await screen.findByText('Review and clean your data')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    expect(screen.getByText('SHEETS (2)')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Students/ })).toBeTruthy();
    expect(workbookMock).toHaveBeenCalledTimes(1);
    // the radio is not shown in the review
    expect(screen.queryByText('Single CSV file')).toBeNull();
  });

  it('Import Base sends the chosen columns and the cleaning settings per sheet', async () => {
    await toReview();
    await screen.findByText(/3 columns detected/);
    fireEvent.click(screen.getByLabelText('Exclude city'));
    fireEvent.click(screen.getByText('Remove duplicate records'));
    await waitFor(() => expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Import Base'));

    const [, file, options] = importMock.mock.calls[0];
    expect((file as File).name).toBe('Sales.xlsx');
    expect(options.format).toBe('xlsx');
    const { tables } = options.config;
    expect(Object.keys(tables)).toEqual(['Students', 'Sources']);
    expect(tables.Students.columns.map((c: { column_name: string }) => c.column_name)).toEqual(['name', 'age']);
    expect(tables.Students.settings).toEqual({ remove_duplicate_records: true, trim_extra_spaces: false, remove_empty_rows: false });
    expect(tables.Sources.columns).toHaveLength(2);
    expect(tables.Sources.settings.remove_duplicate_records).toBe(true);
  });

  it('a workbook that cannot be read shows its message and blocks the import', async () => {
    workbookMock.mockRejectedValue(new Error('a password-protected workbook cannot be imported'));
    await toReview();
    expect((await screen.findByRole('alert')).textContent).toContain('a password-protected workbook cannot be imported');
    expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Back keeps the sheets, and choosing another workbook reads again', async () => {
    const container = await toReview();
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    fireEvent.click(screen.getByText('Back'));
    fireEvent.click(screen.getByText('Next'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    expect(workbookMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Back'));
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File(['y'], 'Other.xlsx')] } });
    fireEvent.click(screen.getByText('Next'));
    await waitFor(() => expect(workbookMock).toHaveBeenCalledTimes(2));
  });
});

describe('ImportSbaseModal checks the name of the new base', () => {
  beforeEach(() => {
    importMock.mockReset();
    importMock.mockImplementation(() => new Promise(() => {}));
  });

  const existing = [{ id: 'b1', title: 'Sales CRM' }];
  const open = (format?: 'csv' | 'xlsx' | 'json') =>
    render(<ImportSbaseModal isOpen workspaceId="ws" format={format} existingBases={existing as never} onClose={vi.fn()} onImported={vi.fn()} />);
  // a loose .json file is read to be checked, so it holds a table
  const choose = async (container: HTMLElement, name: string) => {
    const content = /\.json$/i.test(name) && !/\.sbase\.json$/i.test(name) ? '[{"a":1}]' : 'x';
    await act(async () => {
      fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File([content], name)] } });
      await new Promise((r) => setTimeout(r, 30));
    });
  };
  const nameField = () => screen.getByLabelText('Name of Base') as HTMLInputElement;
  // a loose .json file goes to the review first, so its button is Next
  const importButton = () => screen.getByText(/^(Import Base|Next)$/) as HTMLButtonElement;

  it('stops the name at 50 characters, shows the counter, and puts the requirement in a help tooltip as Create Base does', async () => {
    const { container } = open('json');
    await choose(container, 'students.json');
    expect(nameField().maxLength).toBe(50);
    expect(screen.getByText('Base name requirements:')).toBeTruthy();
    expect(screen.getByText(/Minimum 3 characters/)).toBeTruthy();
    expect(screen.getByText('0/50')).toBeTruthy();
    fireEvent.change(nameField(), { target: { value: 'Sales' } });
    expect(screen.getByText('5/50')).toBeTruthy();
  });

  it('refuses a typed name of fewer than 3 characters, and one that is already used', async () => {
    const { container } = open('json');
    await choose(container, 'students.json');
    fireEvent.change(nameField(), { target: { value: 'ab' } });
    expect(screen.getByRole('alert').textContent).toBe('Base name must be at least 3 characters');
    expect(importButton().disabled).toBe(true);
    fireEvent.change(nameField(), { target: { value: ' sales crm ' } });
    expect(screen.getByRole('alert').textContent).toBe('Base name already exists');
    expect(importButton().disabled).toBe(true);
    fireEvent.change(nameField(), { target: { value: 'Sales' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(importButton().disabled).toBe(false);
  });

  it('with no name typed, a file name that cannot be used asks for a name in words about the file', async () => {
    const { container } = open('json');
    await choose(container, 'a.json');
    expect(screen.getByRole('alert').textContent).toBe('The file name is shorter than 3 characters. Enter a name.');
    expect(screen.queryByText(/Leave empty to use/)).toBeNull();
    expect(importButton().disabled).toBe(true);
    // typing a valid name clears the error, and the helper does not offer the file name
    fireEvent.change(nameField(), { target: { value: 'Students' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('The file name is shorter than 3 characters. Enter a name.')).toBeTruthy();
    expect(screen.queryByText(/Leave empty to use/)).toBeNull();
    expect(importButton().disabled).toBe(false);
  });

  it('with no name typed, a file named after a base that exists is not an error: the name is numbered and shown', async () => {
    const { container } = open('xlsx');
    await choose(container, 'Sales CRM.xlsx.zip');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Leave empty to use “Sales CRM (2)”.')).toBeTruthy();
    expect(importButton().disabled).toBe(false);
  });

  it('with no name typed, a free file name is shown as it is', async () => {
    const { container } = open('json');
    await choose(container, 'students.json');
    expect(screen.getByText('Leave empty to use “students”.')).toBeTruthy();
  });

  it('the number goes on to the next free one', async () => {
    const many = [{ id: 'b1', title: 'Sales CRM' }, { id: 'b2', title: 'Sales CRM (2)' }];
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="json" existingBases={many as never} onClose={vi.fn()} onImported={vi.fn()} />);
    await choose(container, 'Sales CRM.json');
    expect(screen.getByText('Leave empty to use “Sales CRM (3)”.')).toBeTruthy();
  });

  it('a file name of more than 50 characters asks for a name, and is never offered as the name to use', async () => {
    const { container } = open('xlsx');
    await choose(container, `${'x'.repeat(51)}.xlsx.zip`);
    expect(screen.getByRole('alert').textContent).toBe('The file name is longer than 50 characters. Enter a name.');
    expect(importButton().disabled).toBe(true);
    fireEvent.change(nameField(), { target: { value: 'Sales' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('The file name is longer than 50 characters. Enter a name.')).toBeTruthy();
    expect(screen.queryByText(/Leave empty to use/)).toBeNull();
  });

  it('a Sereni Base file is not checked when no name is typed: it keeps the name stored in it', async () => {
    const { container } = open();
    await choose(container, 'a.sbase.zip');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(importButton().disabled).toBe(false);
    // a name typed for it is checked
    fireEvent.change(nameField(), { target: { value: 'ab' } });
    expect(screen.getByRole('alert').textContent).toBe('Base name must be at least 3 characters');
  });
});

describe('ImportSbaseModal reviews a Sereni Base file before it is imported', () => {
  beforeEach(() => {
    importMock.mockReset();
    importMock.mockImplementation(() => new Promise(() => {}));
    sbaseMock.mockReset();
    // the file of the cases shared with the server: Customers and Orders, linked, with a lookup and a view
    sbaseMock.mockImplementation(async () => ({ doc: JSON.parse(JSON.stringify(shared.file)), zipNames: new Set<string>() }));
  });

  const toReview = async () => {
    const utils = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    const input = utils.container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], 'shop.sbase.zip')] } }); });
    fireEvent.click(screen.getByText('Next'));
    await screen.findByText('Review and clean your data');
    return utils;
  };
  const importedConfig = () => importMock.mock.calls[0][2].config;

  it('Next opens the review with a tab per table, the fields and a summary', async () => {
    await toReview();
    expect(sbaseMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('tab', { name: /^Customers/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Orders/ })).toBeTruthy();
    // a table cannot be left out: there is no checkbox on a tab
    expect(screen.queryByLabelText(/Include table/)).toBeNull();
    expect(screen.getByText('TABLES (2)')).toBeTruthy();
    expect(screen.getByText('3 columns detected • 3 columns selected for import')).toBeTruthy();
    // the fields of the first table, with the type the file decided
    expect(screen.getByLabelText('Include Name')).toBeTruthy();
    expect(screen.getByLabelText('Primary key')).toBeTruthy();
    // a link looks like any other column: no badge, only the primary key is marked
    expect(screen.queryByText('Link → Orders')).toBeNull();
  });

  it('an unchanged review imports the file as it is: no settings are sent', async () => {
    await toReview();
    fireEvent.click(screen.getByText('Import Base'));
    expect(importMock).toHaveBeenCalledTimes(1);
    expect(importedConfig()).toBeUndefined();
    expect(importMock.mock.calls[0][2].format).toBe('sbase');
  });

  it('leaving a field out greys what depends on it, and sends only that choice', async () => {
    await toReview();
    // Email is read by the lookup "Customer email" of Orders
    fireEvent.click(screen.getByLabelText('Include Email'));
    fireEvent.click(screen.getByRole('tab', { name: /^Orders/ }));
    const lookup = screen.getByLabelText('Include Customer email') as HTMLInputElement;
    expect(lookup.checked).toBe(false);
    expect(screen.queryByText(/Not imported: it depends/)).toBeNull();
    fireEvent.click(screen.getByText('View details'));
    expect(screen.getByText(/The column "Customer email" in table "Orders" will not be imported because it depends on the column "Email"/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /^Customers/ }));
    expect(screen.getByText('3 columns detected • 2 columns selected for import')).toBeTruthy();
    fireEvent.click(screen.getByText('Import Base'));
    expect(importedConfig()).toEqual({ tables: { t_customers: { fields: { f_email: { include: false } } } } });
  });

  it('ticking a field that went with another brings back what it needs, both ways', async () => {
    await toReview();
    fireEvent.click(screen.getByRole('tab', { name: /^Orders/ }));
    // leaving out the link of Orders takes the other end (Customers.Orders) and the lookup through it
    fireEvent.click(screen.getByLabelText('Include Customer'));
    expect((screen.getByLabelText('Include Customer email') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('tab', { name: /^Customers/ }));
    expect((screen.getByLabelText('Include Orders') as HTMLInputElement).checked).toBe(false);
    // ticking the other end brings the link of Orders back, and with it the lookup
    fireEvent.click(screen.getByLabelText('Include Orders'));
    expect((screen.getByLabelText('Include Orders') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: /^Orders/ }));
    expect((screen.getByLabelText('Include Customer') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Include Customer email') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByText('Import Base'));
    expect(importedConfig()).toBeUndefined();
  });

  it('ticking a lookup brings back the field it reads', async () => {
    await toReview();
    fireEvent.click(screen.getByLabelText('Include Email'));
    fireEvent.click(screen.getByRole('tab', { name: /^Orders/ }));
    fireEvent.click(screen.getByLabelText('Include Customer email'));
    expect((screen.getByLabelText('Include Customer email') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: /^Customers/ }));
    expect((screen.getByLabelText('Include Email') as HTMLInputElement).checked).toBe(true);
  });

  it('a field left out and a new title are sent by key', async () => {
    await toReview();
    fireEvent.click(screen.getByRole('tab', { name: /^Orders/ }));
    fireEvent.click(screen.getByLabelText('Include Notes'));
    fireEvent.change(screen.getByLabelText('Title of Title'), { target: { value: 'Name' } });
    fireEvent.click(screen.getByText('Import Base'));
    expect(importedConfig()).toEqual({ tables: { t_orders: { fields: { f_notes: { include: false }, f_title: { title: 'Name' } } } } });
  });

  it('the cleaning switches work: the rows change, and the settings are sent for every table', async () => {
    await toReview();
    // the grid of Customers (3 rows in the file: one repeated, one empty)
    expect(screen.getByText(/Showing 3 of 3 rows/)).toBeTruthy();
    fireEvent.click(screen.getByText('Remove empty rows'));
    expect(screen.getByText(/Showing 2 of 2 rows/)).toBeTruthy();
    fireEvent.click(screen.getByText('Remove duplicate records'));
    expect(screen.getByText(/Showing 1 of 1 rows/)).toBeTruthy();
    expect(screen.getByText(/3 total records in Sereni Base file/)).toBeTruthy();
    fireEvent.click(screen.getByText('Import Base'));
    const on = { remove_duplicate_records: true, trim_extra_spaces: false, remove_empty_rows: true };
    expect(importedConfig()).toEqual({ tables: { t_customers: { settings: on }, t_orders: { settings: on } } });
  });

  it('with "apply to all tables" off, the switches belong to the table that is shown', async () => {
    await toReview();
    fireEvent.click(screen.getByLabelText('Apply Cleanup Settings to All Tables'));
    fireEvent.click(screen.getByText('Remove empty rows'));
    fireEvent.click(screen.getByText('Import Base'));
    expect(importedConfig()).toEqual({ tables: { t_customers: { settings: { remove_duplicate_records: false, trim_extra_spaces: false, remove_empty_rows: true } } } });
  });

  it('a problem blocks Import Base; a warning does not', async () => {
    await toReview();
    // two fields with one title are refused by the server, so the review says so
    fireEvent.click(screen.getByRole('tab', { name: /^Orders/ }));
    fireEvent.change(screen.getByLabelText('Title of Total'), { target: { value: 'Title' } });
    expect(screen.getAllByRole('alert').map((a) => a.textContent).join(' ')).toContain('called');
    expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Title of Total'), { target: { value: 'Total' } });
    expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false);

    // a field left out changes a view: it is not a problem
    fireEvent.click(screen.getByLabelText('Include Notes'));
    expect((screen.getByText('Import Base') as HTMLButtonElement).disabled).toBe(false);
  });

  it('Back keeps the choices, and the file is not read again', async () => {
    await toReview();
    fireEvent.click(screen.getByLabelText('Include Email'));
    fireEvent.click(screen.getByText('Back'));
    expect(screen.getByText('Name of Base')).toBeTruthy();
    fireEvent.click(screen.getByText('Next'));
    expect((screen.getByLabelText('Include Email') as HTMLInputElement).checked).toBe(false);
    expect(sbaseMock).toHaveBeenCalledTimes(1);
  });

  it('choosing another file starts the review again', async () => {
    const { container } = await toReview();
    fireEvent.click(screen.getByText('Back'));
    await act(async () => { fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File(['y'], 'other.sbase.zip')] } }); });
    fireEvent.click(screen.getByText('Next'));
    await screen.findByText('Review and clean your data');
    expect(sbaseMock).toHaveBeenCalledTimes(2);
  });

  it('a file that cannot be read says why and stays on the first step', async () => {
    sbaseMock.mockRejectedValue(new Error('the zip has no base.sbase.json'));
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    await act(async () => { fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File(['x'], 'a.zip')] } }); });
    await act(async () => { fireEvent.click(screen.getByText('Next')); });
    expect(await screen.findByText('the zip has no base.sbase.json')).toBeTruthy();
    expect(screen.queryByText('Review and clean your data')).toBeNull();
    expect(importMock).not.toHaveBeenCalled();
  });
});

describe('ImportSbaseModal refuses what is over 25 MB when it is chosen', () => {
  beforeEach(() => {
    importMock.mockReset();
    sbaseMock.mockReset();
  });
  const MB = 1024 * 1024;
  const sized = (name: string, bytes: number) => {
    const file = new File(['a,b\n1,2\n'], name);
    Object.defineProperty(file, 'size', { value: bytes });
    return file;
  };
  const choose = async (container: HTMLElement, files: File[]) => {
    await act(async () => { fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files } }); });
  };

  it('a Sereni Base zip over 25 MB is taken (its attachments can be left out), and an xlsx of that size is not', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="xlsx" onClose={vi.fn()} onImported={vi.fn()} />);
    await choose(container, [sized('book.xlsx', 26 * MB)]);
    expect(screen.getByRole('alert').textContent).toContain('The file book.xlsx is 26.0 MB, exceeding the maximum allowed import size of 25 MB');
  });

  it('a file of exactly 25 MB is taken', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" onClose={vi.fn()} onImported={vi.fn()} />);
    await choose(container, [sized('ok.sbase.zip', 25 * MB)]);
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByText('Next') as HTMLButtonElement).disabled).toBe(false);
  });

  it.each(['xlsx', 'json'] as const)('a %s import refuses a file over 25 MB', async (format) => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format={format} onClose={vi.fn()} onImported={vi.fn()} />);
    await choose(container, [sized(format === 'xlsx' ? 'book.xlsx' : 'big.zip', 30 * MB)]);
    expect(screen.getByRole('alert').textContent).toMatch(/exceeding the maximum allowed import size of 25 MB|An import may be at most 25 MB/);
  });

  it('several CSV files over 25 MB together are refused, and the files already chosen stay', async () => {
    const { container } = render(<ImportSbaseModal isOpen workspaceId="ws" format="csv" onClose={vi.fn()} onImported={vi.fn()} />);
    await choose(container, [sized('first.csv', 20 * MB)]);
    expect(await screen.findByText('first.csv')).toBeTruthy();
    await choose(container, [sized('second.csv', 8 * MB)]);
    expect((await screen.findByRole('alert')).textContent).toContain('These files total 28.0 MB. An import may be at most 25 MB in all');
    expect(screen.queryByText('second.csv')).toBeNull();
    expect(screen.getByText('first.csv')).toBeTruthy();
  });
});
