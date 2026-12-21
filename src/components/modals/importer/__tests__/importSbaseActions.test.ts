import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  importBase: vi.fn(),
  trackJob: vi.fn(),
  announce: vi.fn(),
  openZipTables: vi.fn(),
  openSbase: vi.fn(),
  stripAttachments: vi.fn(),
  isOversizedZip: vi.fn(),
  startReview: vi.fn(),
  startExcelReview: vi.fn(),
  startZipReview: vi.fn(),
  startSbaseReview: vi.fn(),
  pickLooseZip: vi.fn(),
  pickLooseFiles: vi.fn(),
}));

vi.mock('../../../../service/baseExportService', () => ({ importBaseFromSbase: m.importBase }));
vi.mock('../../../../service/jobsEvents', () => ({ announceJobInBackground: m.announce, trackJob: m.trackJob }));
vi.mock('../zipEntries', () => ({ openZipTables: m.openZipTables }));
vi.mock('../sbaseFile', () => ({ openSbase: m.openSbase }));
vi.mock('../stripAttachments', () => ({ isOversizedZip: m.isOversizedZip, stripAttachments: m.stripAttachments }));
vi.mock('../looseFileCheck', () => ({ pickLooseZip: m.pickLooseZip, pickLooseFiles: m.pickLooseFiles }));
vi.mock('../importSbaseReaders', () => ({
  startReview: m.startReview,
  startExcelReview: m.startExcelReview,
  startZipReview: m.startZipReview,
  startSbaseReview: m.startSbaseReview,
  zipReadMessage: (name: string, e: any) => `${name}: ${e?.message}`,
}));

import {
  changeApplyToAll, changeCleanup, changeMapping, changeSbase, cleanupOf, closeModal, importReviewed,
  makeHandlers, nextStep, pickFile, pickLoose, removeLoose, resetForm, start,
} from '../importSbaseActions';
import { NO_CLEANUP } from '../importSbaseCtx';

// a ctx whose setters record their calls; functional updates are run against `state`
const makeCtx = (over: Record<string, any> = {}): any => {
  const ctx: any = {
    workspaceId: 'ws', format: 'sbase', isFlat: false, isXlsx: false, hasLoose: false, looseXlsx: false, zipReview: false,
    hasFile: true, file: new File(['x'], 'a.sbase.zip'), looseFiles: [], zipEntries: [], looseKind: null, reviews: [], selectedReview: '',
    applyToAll: true, sharedCleanup: NO_CLEANUP, cleanupByFile: {}, title: 'T', includeData: true, includeAttachments: true,
    includeAutomations: true, includeSystemColumns: true, attachmentsOff: false, nameError: '', chosenName: 'Name',
    phase: 'pick', toast: { success: vi.fn(), error: vi.fn() }, onClose: vi.fn(), onImported: vi.fn(),
    inputRef: { current: { value: 'v' } }, abortRef: { current: null }, jobIdRef: { current: null }, runCounter: { current: 0 },
    attachedRun: { current: null }, readAbortRef: { current: null }, sbaseRead: { current: 0 }, sbaseOpened: { current: null },
    sbase: null,
    ...over,
  };
  for (const key of ['File', 'LooseFiles', 'ZipEntries', 'Step', 'Reviews', 'SelectedReview', 'ReviewError', 'Sbase', 'SbaseReading', 'SelectedSbaseTable', 'ApplyToAll', 'SharedCleanup', 'CleanupByFile', 'Title', 'IncludeData', 'IncludeAttachments', 'IncludeAutomations', 'IncludeSystemColumns', 'Dragging', 'FileError', 'Phase', 'Percent', 'Job', 'Error', 'Problems', 'ServerLog']) {
    ctx[`set${key}`] = vi.fn();
  }
  return ctx;
};

const applied = (setter: any, prev: any) => {
  const arg = setter.mock.calls.at(-1)[0];
  return typeof arg === 'function' ? arg(prev) : arg;
};

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset());
  m.isOversizedZip.mockReturnValue(false);
});

describe('resetForm / closeModal', () => {
  it('resets every piece of state and aborts a running read', () => {
    const abort = vi.fn();
    const ctx = makeCtx({ readAbortRef: { current: { abort } } });
    resetForm(ctx);
    expect(abort).toHaveBeenCalled();
    expect(ctx.setStep).toHaveBeenCalledWith('pick');
    expect(ctx.setFile).toHaveBeenCalledWith(null);
    expect(ctx.sbaseRead.current).toBe(1);
  });

  it('just closes when nothing runs', () => {
    const abort = vi.fn();
    const ctx = makeCtx({ abortRef: { current: { abort } } });
    closeModal(ctx);
    expect(abort).toHaveBeenCalled();
    expect(ctx.onClose).toHaveBeenCalled();
    expect(m.announce).not.toHaveBeenCalled();
  });

  it('hands a running import over to the Jobs panel', () => {
    const abort = vi.fn();
    const ctx = makeCtx({ phase: 'running', jobIdRef: { current: 'job1' }, abortRef: { current: { abort } }, attachedRun: { current: 3 } });
    closeModal(ctx);
    expect(m.announce).toHaveBeenCalledWith('import');
    expect(m.trackJob).toHaveBeenCalledWith({ id: 'job1', type: 'import', title: 'Name' });
    expect(abort).toHaveBeenCalled();
    expect(ctx.attachedRun.current).toBeNull();
    expect(ctx.onClose).toHaveBeenCalled();
  });

  it('does not track when the server has not answered with a job yet', () => {
    const ctx = makeCtx({ phase: 'running' });
    closeModal(ctx);
    expect(m.trackJob).not.toHaveBeenCalled();
    expect(ctx.onClose).toHaveBeenCalled();
  });
});

describe('pickFile', () => {
  it('refuses a wrong extension', async () => {
    const ctx = makeCtx();
    await pickFile(ctx, new File(['x'], 'a.txt'));
    expect(ctx.setFileError).toHaveBeenCalledWith('Only .zip files are supported.');
    expect(ctx.setFile).toHaveBeenCalledWith(null);
    expect(ctx.inputRef.current.value).toBe('');
  });

  it('names .xlsx in the message for an xlsx import', async () => {
    const ctx = makeCtx({ isXlsx: true });
    await pickFile(ctx, new File(['x'], 'a.txt'));
    expect(ctx.setFileError).toHaveBeenCalledWith('Only .xlsx or .zip files are supported.');
  });

  it('refuses a file that is too big', async () => {
    const ctx = makeCtx();
    const big = new File(['x'], 'a.sbase.zip');
    Object.defineProperty(big, 'size', { value: 100 * 1024 * 1024 });
    await pickFile(ctx, big);
    expect(ctx.setFile).toHaveBeenCalledWith(null);
    expect(ctx.setFileError.mock.calls.at(-1)[0]).toBeTruthy();
  });

  it('keeps an oversized zip so it can be imported without attachments', async () => {
    m.isOversizedZip.mockReturnValue(true);
    m.openSbase.mockResolvedValue({});
    const ctx = makeCtx();
    const picked = new File(['x'], 'a.sbase.zip');
    await pickFile(ctx, picked);
    expect(ctx.setFile).toHaveBeenCalledWith(picked);
  });

  it('opens a sbase file and keeps it', async () => {
    m.openSbase.mockResolvedValue({ doc: 1 });
    const ctx = makeCtx();
    const picked = new File(['x'], 'a.sbase.zip');
    await pickFile(ctx, picked);
    expect(ctx.sbaseOpened.current).toEqual({ file: picked, opened: { doc: 1 } });
    expect(ctx.setFileError).toHaveBeenLastCalledWith('');
    expect(ctx.setFile).toHaveBeenCalledWith(picked);
  });

  it('refuses a sbase file that cannot be read, with its message or a default', async () => {
    m.openSbase.mockRejectedValueOnce(new Error('no base.sbase.json'));
    let ctx = makeCtx();
    await pickFile(ctx, new File(['x'], 'a.sbase.zip'));
    expect(ctx.setFileError).toHaveBeenCalledWith('no base.sbase.json');
    m.openSbase.mockRejectedValueOnce({});
    ctx = makeCtx();
    await pickFile(ctx, new File(['x'], 'a.sbase.zip'));
    expect(ctx.setFileError).toHaveBeenCalledWith('The file could not be read');
  });

  it('opens the tables of a flat zip, and refuses one that cannot be read', async () => {
    m.openZipTables.mockResolvedValueOnce({});
    let ctx = makeCtx({ isFlat: true, format: 'csv' });
    const ok = new File(['x'], 'a.zip');
    await pickFile(ctx, ok);
    expect(ctx.setFile).toHaveBeenCalledWith(ok);
    m.openZipTables.mockRejectedValueOnce(new Error('bad'));
    ctx = makeCtx({ isFlat: true, format: 'csv' });
    await pickFile(ctx, new File(['x'], 'b.zip'));
    expect(ctx.setFileError).toHaveBeenCalledWith('b.zip: bad');
  });

  it('accepts a flat non-zip (xlsx) file without opening it, and null clears', async () => {
    let ctx = makeCtx({ isFlat: true, isXlsx: true });
    const x = new File(['x'], 'a.xlsx');
    await pickFile(ctx, x);
    expect(m.openZipTables).not.toHaveBeenCalled();
    expect(ctx.setFile).toHaveBeenCalledWith(x);
    ctx = makeCtx({ isFlat: true });
    await pickFile(ctx, null);
    expect(ctx.setFile).toHaveBeenCalledWith(null);
  });

  it('works without an input element', async () => {
    const ctx = makeCtx({ inputRef: { current: null }, isFlat: true });
    await pickFile(ctx, null);
    expect(ctx.setFile).toHaveBeenCalledWith(null);
  });
});

describe('pickLoose', () => {
  const result = (over: any = {}) => ({ files: [new File(['a'], 'a.csv')], zip: null, error: '', ...over });

  it('does nothing without files or a kind', async () => {
    const ctx = makeCtx({ looseKind: 'csv' });
    await pickLoose(ctx, []);
    await pickLoose(makeCtx({ looseKind: null }), [new File(['x'], 'a.csv')]);
    expect(ctx.setLooseFiles).not.toHaveBeenCalled();
  });

  it('adds loose files read by pickLooseFiles', async () => {
    m.pickLooseZip.mockReturnValue(null);
    const r = result({ error: 'one skipped' });
    m.pickLooseFiles.mockResolvedValue(r);
    const ctx = makeCtx({ looseKind: 'csv' });
    await pickLoose(ctx, [new File(['x'], 'a.csv')]);
    expect(ctx.setLooseFiles).toHaveBeenCalledWith(r.files);
    expect(ctx.setFile).toHaveBeenCalledWith(null);
    expect(ctx.setFileError).toHaveBeenCalledWith('one skipped');
  });

  it('answers a zip at once and checks that it opens', async () => {
    const zip = new File(['x'], 'all.zip');
    m.pickLooseZip.mockReturnValue(result({ files: [], zip }));
    m.openZipTables.mockResolvedValue({});
    const ctx = makeCtx({ looseKind: 'csv', format: 'csv' });
    await pickLoose(ctx, [zip]);
    expect(m.pickLooseFiles).not.toHaveBeenCalled();
    expect(ctx.setFile).toHaveBeenCalledWith(zip);
  });

  it('refuses a zip that cannot be read', async () => {
    const zip = new File(['x'], 'all.zip');
    m.pickLooseZip.mockReturnValue(result({ files: [], zip }));
    m.openZipTables.mockRejectedValue(new Error('broken'));
    const ctx = makeCtx({ looseKind: 'csv', format: 'csv' });
    await pickLoose(ctx, [zip]);
    expect(ctx.setFileError).toHaveBeenCalledWith('all.zip: broken');
    expect(ctx.setLooseFiles).not.toHaveBeenCalled();
  });

  it('does not reopen the zip that is already chosen', async () => {
    const zip = new File(['x'], 'all.zip');
    m.pickLooseZip.mockReturnValue(result({ files: [], zip }));
    const ctx = makeCtx({ looseKind: 'csv', file: zip });
    await pickLoose(ctx, [zip]);
    expect(m.openZipTables).not.toHaveBeenCalled();
    expect(ctx.setLooseFiles).toHaveBeenCalled();
  });

  it('refuses files that together are too big and keeps the list', async () => {
    const big = new File(['a'], 'a.csv');
    Object.defineProperty(big, 'size', { value: 30 * 1024 * 1024 });
    m.pickLooseZip.mockReturnValue(null);
    m.pickLooseFiles.mockResolvedValue(result({ files: [big] }));
    const ctx = makeCtx({ looseKind: 'csv' });
    await pickLoose(ctx, [big]);
    expect(ctx.setFileError.mock.calls.at(-1)[0]).toBeTruthy();
    expect(ctx.setLooseFiles).not.toHaveBeenCalled();
  });

  it('refuses a zip that is over the size limit', async () => {
    const zip = new File(['x'], 'all.zip');
    Object.defineProperty(zip, 'size', { value: 30 * 1024 * 1024 });
    m.pickLooseZip.mockReturnValue(result({ files: [], zip }));
    const ctx = makeCtx({ looseKind: 'csv' });
    await pickLoose(ctx, [zip]);
    expect(ctx.setLooseFiles).not.toHaveBeenCalled();
  });
});

describe('small state handlers', () => {
  it('removeLoose drops the file and its review', () => {
    const a = new File(['a'], 'a.csv');
    const b = new File(['b'], 'b.csv');
    const ctx = makeCtx({ looseFiles: [a, b] });
    removeLoose(ctx, 0);
    expect(applied(ctx.setLooseFiles, [a, b])).toEqual([b]);
    expect(applied(ctx.setReviews, [{ file: a }, { file: b }])).toEqual([{ file: b }]);
    expect(ctx.setFileError).toHaveBeenCalledWith('');
    const none = makeCtx({ looseFiles: [] });
    removeLoose(none, 3);
    expect(none.setReviews).not.toHaveBeenCalled();
  });

  it('changeMapping patches only the named file, filling defaults', () => {
    const ctx = makeCtx();
    changeMapping(ctx, 'a.csv', 'k', { include: false });
    const out = applied(ctx.setReviews, [
      { name: 'a.csv', mappings: {} },
      { name: 'b.csv', mappings: {} },
      { name: 'a.csv2' },
    ]);
    expect(out[0].mappings.k).toEqual({ sourceName: 'k', include: false, fieldType: 'text', defaultValue: '' });
    expect(out[1].mappings).toEqual({});
    expect(out[2]).toEqual({ name: 'a.csv2' });
    expect(ctx.setReviewError).toHaveBeenCalledWith('');
    const keep = applied(ctx.setReviews, [{ name: 'a.csv', mappings: { k: { sourceName: 'S', include: true, fieldType: 'number', defaultValue: '5' } } }]);
    expect(keep[0].mappings.k).toEqual({ sourceName: 'S', include: false, fieldType: 'number', defaultValue: '5' });
  });

  it('cleanupOf / changeCleanup follow "apply to all"', () => {
    const own = { removeDuplicateRecords: true, trimExtraSpaces: false, removeEmptyRows: false };
    const shared = makeCtx({ sharedCleanup: own });
    expect(cleanupOf(shared, 'a')).toBe(own);
    changeCleanup(shared, 'a', own);
    expect(shared.setSharedCleanup).toHaveBeenCalledWith(own);

    const per = makeCtx({ applyToAll: false, cleanupByFile: { a: own } });
    expect(cleanupOf(per, 'a')).toBe(own);
    expect(cleanupOf(per, 'zz')).toBe(NO_CLEANUP);
    changeCleanup(per, 'b', own);
    expect(applied(per.setCleanupByFile, { a: own })).toEqual({ a: own, b: own });
  });

  it('changeApplyToAll copies the settings in the direction it is turned', () => {
    const own = { removeDuplicateRecords: true, trimExtraSpaces: true, removeEmptyRows: false };
    const on = makeCtx({ applyToAll: false, cleanupByFile: { a: own }, selectedReview: 'a' });
    changeApplyToAll(on, true);
    expect(on.setSharedCleanup).toHaveBeenCalledWith(own);
    expect(on.setApplyToAll).toHaveBeenCalledWith(true);

    const off = makeCtx({ sharedCleanup: own, reviews: [{ name: 'a' }, { name: 'b' }] });
    changeApplyToAll(off, false);
    expect(off.setCleanupByFile).toHaveBeenCalledWith({ a: own, b: own });
    expect(off.setApplyToAll).toHaveBeenCalledWith(false);
  });

  it('changeSbase edits a copy of the selection, and ignores no state', () => {
    const ctx = makeCtx();
    const change = vi.fn((s: any) => { s.x = 2; });
    changeSbase(ctx, change);
    const current = { selection: { x: 1 }, other: true };
    const out = applied(ctx.setSbase, current);
    expect(out).toEqual({ selection: { x: 2 }, other: true });
    expect(current.selection.x).toBe(1);
    expect(ctx.setSbase.mock.calls[0][0](null)).toBeNull();
  });
});

describe('start', () => {
  it('does nothing without a file, workspace or with a name error', async () => {
    for (const over of [{ hasFile: false }, { workspaceId: '' }, { nameError: 'bad' }]) {
      await start(makeCtx(over));
    }
    expect(m.importBase).not.toHaveBeenCalled();
  });

  it('refuses an oversized zip while attachments are on', async () => {
    m.isOversizedZip.mockReturnValue(true);
    const ctx = makeCtx();
    await start(ctx);
    expect(ctx.setFileError.mock.calls[0][0]).toContain('Untick "Import attachment"');
    expect(m.importBase).not.toHaveBeenCalled();
  });

  it('strips attachments from an oversized zip when they are off, and uploads the result', async () => {
    m.isOversizedZip.mockReturnValue(true);
    const stripped = new File(['x'], 'a.sbase.zip');
    m.stripAttachments.mockResolvedValue(stripped);
    m.importBase.mockResolvedValue({ status: 'completed', base_title: 'B' });
    const ctx = makeCtx({ includeAttachments: false });
    await start(ctx);
    expect(m.importBase.mock.calls[0][1]).toBe(stripped);
    expect(m.importBase.mock.calls[0][2]).toMatchObject({ includeAttachments: false });
  });

  it('stops when the stripped zip is still too big', async () => {
    m.isOversizedZip.mockReturnValue(true);
    const stripped = new File(['x'], 'a.sbase.zip');
    Object.defineProperty(stripped, 'size', { value: 100 * 1024 * 1024 });
    m.stripAttachments.mockResolvedValue(stripped);
    const ctx = makeCtx({ includeAttachments: false });
    await start(ctx);
    expect(ctx.setPhase).toHaveBeenLastCalledWith('pick');
    expect(m.importBase).not.toHaveBeenCalled();
  });

  it('stops when the zip cannot be stripped', async () => {
    m.isOversizedZip.mockReturnValue(true);
    m.stripAttachments.mockRejectedValue(new Error('x'));
    const ctx = makeCtx({ includeAttachments: false });
    await start(ctx);
    expect(ctx.setFileError).toHaveBeenCalledWith('The file could not be read');
    expect(m.importBase).not.toHaveBeenCalled();
  });

  it('shows a completed job when attached', async () => {
    const job = { status: 'completed', base_title: 'Shop' };
    m.importBase.mockImplementation(async (_w, _f, _o, onProgress, _s, onStarted) => { onProgress(40); onStarted({ id: 'j1' }); return job; });
    const ctx = makeCtx();
    await start(ctx);
    expect(ctx.setPercent).toHaveBeenCalledWith(40);
    expect(ctx.jobIdRef.current).toBe('j1');
    expect(ctx.onImported).toHaveBeenCalledWith(job);
    expect(ctx.setJob).toHaveBeenCalledWith(job);
    expect(ctx.setPhase).toHaveBeenLastCalledWith('done');
    expect(m.trackJob).not.toHaveBeenCalled();
  });

  it('shows a failed job when attached, with its default message', async () => {
    m.importBase.mockResolvedValue({ status: 'failed', result: { problems: ['p'], error_log: 'log' } });
    const ctx = makeCtx();
    await start(ctx);
    expect(ctx.setError).toHaveBeenCalledWith('Import failed');
    expect(ctx.setProblems).toHaveBeenCalledWith(['p']);
    expect(ctx.setServerLog).toHaveBeenLastCalledWith('log');
    expect(ctx.setPhase).toHaveBeenLastCalledWith('failed');
  });

  it('shows a failed job without result details', async () => {
    m.importBase.mockResolvedValue({ status: 'failed', error: 'boom' });
    const ctx = makeCtx();
    await start(ctx);
    expect(ctx.setError).toHaveBeenCalledWith('boom');
    expect(ctx.setProblems).toHaveBeenLastCalledWith([]);
    expect(ctx.setServerLog).toHaveBeenLastCalledWith('');
  });

  it('hands over at once when the job starts after the dialog was minimized', async () => {
    m.importBase.mockImplementation(async (_w, _f, _o, _p, _s, onStarted) => {
      ctx.attachedRun.current = null;
      onStarted({ id: 'j3' });
      return { status: 'completed' };
    });
    const ctx = makeCtx();
    await start(ctx);
    expect(m.trackJob).toHaveBeenCalledWith({ id: 'j3', type: 'import', title: 'Name' });
    expect(ctx.toast.success).toHaveBeenCalledWith('“The base” was imported.');
  });

  it('toasts a failed job when detached', async () => {
    m.importBase.mockImplementation(async () => { ctx.attachedRun.current = null; return { status: 'failed', error: 'nope' }; });
    const ctx = makeCtx();
    await start(ctx);
    expect(ctx.toast.error).toHaveBeenCalledWith('Import failed: nope');
  });

  it('shows an upload error when attached, with problems', async () => {
    m.importBase.mockRejectedValue(Object.assign(new Error('bad file'), { problems: ['x'] }));
    const ctx = makeCtx();
    await start(ctx);
    expect(ctx.setError).toHaveBeenCalledWith('bad file');
    expect(ctx.setProblems).toHaveBeenLastCalledWith(['x']);
    expect(ctx.setPhase).toHaveBeenLastCalledWith('failed');
  });

  it('uses defaults for an error without details', async () => {
    m.importBase.mockRejectedValue({});
    const ctx = makeCtx();
    await start(ctx);
    expect(ctx.setError).toHaveBeenCalledWith('Import failed');
    expect(ctx.setProblems).toHaveBeenLastCalledWith([]);
  });

  it('toasts an upload error when detached', async () => {
    m.importBase.mockImplementation(async () => { ctx.attachedRun.current = null; throw new Error('late'); });
    const ctx = makeCtx();
    await start(ctx);
    expect(ctx.toast.error).toHaveBeenCalledWith('Import failed: late');
    m.importBase.mockImplementation(async () => { ctx2.attachedRun.current = null; throw {}; });
    const ctx2 = makeCtx();
    await start(ctx2);
    expect(ctx2.toast.error).toHaveBeenCalledWith('Import failed: Import failed');
  });

  it('ignores an abort', async () => {
    m.importBase.mockRejectedValue(Object.assign(new Error('a'), { name: 'AbortError' }));
    const ctx = makeCtx();
    await start(ctx);
    expect(ctx.setError).not.toHaveBeenCalledWith('a');
    expect(ctx.setPhase).not.toHaveBeenCalledWith('failed');
  });

  it('uploads loose files and sends flat options', async () => {
    m.importBase.mockResolvedValue({ status: 'completed' });
    const loose = [new File(['a'], 'a.csv')];
    const ctx = makeCtx({ hasLoose: true, looseFiles: loose, isFlat: true, format: 'csv' });
    await start(ctx, { tables: {} } as any);
    expect(m.importBase.mock.calls[0][1]).toBe(loose);
    expect(m.importBase.mock.calls[0][2]).toMatchObject({ includeAutomations: false, includeSystemColumns: false, config: { tables: {} } });
  });

  it('sends system columns only with data', async () => {
    m.importBase.mockResolvedValue({ status: 'completed' });
    await start(makeCtx({ includeData: false }));
    expect(m.importBase.mock.calls[0][2]).toMatchObject({ includeSystemColumns: false, includeAutomations: true });
  });
});

describe('importReviewed', () => {
  const preview = { columns: [{ key: 'a', label: 'A', sampleValue: '', inferredFieldType: 'text', inferredDefaultValue: '' }], rows: [], totalRows: 0 };
  const ready = (over: any = {}) => ({ name: 'a.csv', status: 'ready', preview, mappings: { a: { sourceName: 'A', include: true, fieldType: 'text', defaultValue: '' } }, ...over });

  it('waits for files that are still being read (one file or several)', () => {
    let ctx = makeCtx({ reviews: [ready({ status: 'reading' })] });
    importReviewed(ctx);
    expect(ctx.setReviewError.mock.calls[0][0]).toContain('Wait until the file has been read');
    ctx = makeCtx({ file: null, reviews: [ready({ status: 'error' })] });
    importReviewed(ctx);
    expect(ctx.setReviewError.mock.calls[0][0]).toContain('every file has been read');
  });

  it('flags a bad column title', () => {
    const ctx = makeCtx({ reviews: [ready({ mappings: { a: { sourceName: ' ', include: true, fieldType: 'text', defaultValue: '' } } })] });
    importReviewed(ctx);
    expect(ctx.setSelectedReview).toHaveBeenCalledWith('a.csv');
    expect(ctx.setReviewError.mock.calls[0][0]).toContain('Column title is required');
  });

  it('flags a file with no column included', () => {
    const ctx = makeCtx({ reviews: [ready({ mappings: { a: { sourceName: 'A', include: false, fieldType: 'text', defaultValue: '' } } })] });
    importReviewed(ctx);
    expect(ctx.setReviewError).toHaveBeenCalledWith('Please include at least one column of a.csv before importing.');
  });

  it('starts the import with the chosen columns', async () => {
    m.importBase.mockResolvedValue({ status: 'completed' });
    const ctx = makeCtx({ reviews: [ready(), ready({ name: 'b.csv', mappings: undefined })] });
    importReviewed(ctx);
    await vi.waitFor(() => expect(m.importBase).toHaveBeenCalled());
    expect(Object.keys(m.importBase.mock.calls[0][2].config.tables)).toContain('a.csv');
  });
});

describe('nextStep', () => {
  it('shows the oversized message instead of going on', () => {
    m.isOversizedZip.mockReturnValue(true);
    const ctx = makeCtx();
    nextStep(ctx);
    expect(ctx.setFileError).toHaveBeenCalled();
    expect(m.startSbaseReview).not.toHaveBeenCalled();
  });

  it.each([
    ['loose files', { hasLoose: true }, 'startReview'],
    ['loose xlsx', { looseXlsx: true }, 'startExcelReview'],
    ['a zip review', { zipReview: true }, 'startZipReview'],
    ['a sbase file', { isFlat: false }, 'startSbaseReview'],
  ])('reviews %s', (_n, over, fn) => {
    nextStep(makeCtx(over));
    expect((m as any)[fn]).toHaveBeenCalled();
  });

  it('starts a flat import directly otherwise', async () => {
    m.importBase.mockResolvedValue({ status: 'completed' });
    nextStep(makeCtx({ isFlat: true }));
    await vi.waitFor(() => expect(m.importBase).toHaveBeenCalled());
  });
});

describe('makeHandlers', () => {
  it('binds each handler to the ctx', async () => {
    const ctx = makeCtx({ isFlat: true });
    const h = makeHandlers(ctx);
    h.close();
    expect(ctx.onClose).toHaveBeenCalled();
    await h.pickFile(null);
    await h.pickLoose([]);
    h.removeLoose(0);
    h.changeMapping('a', 'k', {});
    expect(h.cleanupOf('a')).toBe(NO_CLEANUP);
    h.changeCleanup('a', NO_CLEANUP);
    h.changeApplyToAll(true);
    h.importReviewed();
    h.changeSbase(() => undefined);
    m.importBase.mockResolvedValue({ status: 'completed' });
    await h.start();
    h.nextStep();
    expect(ctx.setApplyToAll).toHaveBeenCalledWith(true);
  });
});
