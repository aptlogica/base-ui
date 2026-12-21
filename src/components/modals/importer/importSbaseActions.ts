// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { numberedName } from './importSbaseDerived';
import { importBaseFromSbase, type ImportJob } from '../../../service/baseExportService';
import { announceJobInBackground, trackJob } from '../../../service/jobsEvents';
import { pickLooseFiles, pickLooseZip, type LooseKind } from './looseFileCheck';
import { listZip, zipWithout } from './zipListing';
import { findColumnTitleProblem } from './importColumnTitle';
import { buildCleanupSettings, buildImportColumns } from './importPayload';
import { IMPORT_MAX_BYTES, importFileSizeProblem, importTotalSizeProblem } from './importFileSize';
import { isOversizedZip, stripAttachments } from './stripAttachments';
import { openZipTables, type ZipKind } from './zipEntries';
import { openSbase } from './sbaseFile';
import type { SbaseImportConfig, SbaseSelection } from './sbaseSelection';
import type { ImportColumnMapping, ImportCsvConfig } from './ImportTypes';
import type { FileReview } from './ImportCsvReview';
import type { ImportCleanupOptionsState } from './ImportCleanupOptions';
import { NO_CLEANUP, type ImportCtx } from './importSbaseCtx';
import { startExcelReview, startReview, startSbaseReview, startZipReview, zipReadMessage } from './importSbaseReaders';

export const resetForm = (ctx: ImportCtx): void => {
  ctx.readAbortRef.current?.abort(); ctx.sbaseRead.current += 1; ctx.setSbase(null); ctx.setSbaseReading(false); ctx.setSelectedSbaseTable(''); ctx.setStep('pick'); ctx.setReviews([]); ctx.setSelectedReview(''); ctx.setReviewError(''); ctx.setApplyToAll(true); ctx.setSharedCleanup(NO_CLEANUP); ctx.setCleanupByFile({});
  ctx.setFile(null); ctx.setLooseFiles([]); ctx.setZipEntries([]); ctx.setTitle(''); ctx.setIncludeData(true); ctx.setIncludeAttachments(true); ctx.setIncludeAutomations(false); ctx.setIncludeSystemColumns(false); ctx.setDragging(false); ctx.setFileError(''); ctx.setPhase('pick'); ctx.setPercent(0); ctx.setJob(null); ctx.setError(''); ctx.setProblems([]);
};

// The Jobs panel follows the import from now on: it is tracked there, and this dialog stops asking the server for it
const handOverToJobsPanel = (ctx: ImportCtx): void => {
  const id = ctx.jobIdRef.current;
  if (!id) return;
  trackJob({ id, type: 'import', title: ctx.chosenName });
  ctx.abortRef.current?.abort();
};

// While an import runs on the server, closing the dialog detaches it and clears the form, so another import can be
// started; the import itself carries on. Otherwise the dialog is just closed and cleared.
export const closeModal = (ctx: ImportCtx): void => {
  if (ctx.phase === 'running') {
    ctx.attachedRun.current = null;
    announceJobInBackground('import');
    // The Jobs panel follows the job from here, so this dialog stops asking for it. Before the server has answered
    // there is no job yet: the upload carries on, and the job is handed over when it starts (see onJobStarted).
    handOverToJobsPanel(ctx);
    resetForm(ctx);
    ctx.onClose();
    return;
  }
  ctx.abortRef.current?.abort();
  resetForm(ctx);
  ctx.onClose();
};

const zipProblem = async (ctx: ImportCtx, zip: File): Promise<string> => {
  try {
    await openZipTables(zip, ctx.format as ZipKind);
    return '';
  } catch (e: any) {
    return zipReadMessage(zip.name, e);
  }
};

const sbaseProblem = async (ctx: ImportCtx, picked: File): Promise<string> => {
  try {
    ctx.sbaseOpened.current = { file: picked, opened: await openSbase(picked) };
    return '';
  } catch (e: any) {
    return e?.message || 'The file could not be read';
  }
};

// returns '' (not a promise) when there is nothing to open, so choosing a file stays synchronous then
const pickedProblem = (ctx: ImportCtx, picked: File): Promise<string> | string => {
  if (!ctx.isFlat) return sbaseProblem(ctx, picked);
  if (picked.name.toLowerCase().endsWith('.zip')) return zipProblem(ctx, picked);
  return '';
};

// Only a .zip can be imported (an export is always one), or for xlsx an .xlsx workbook, as well
export const pickFile = async (ctx: ImportCtx, picked: File | null): Promise<void> => {
  const { isXlsx } = ctx;
  if (ctx.inputRef.current) ctx.inputRef.current.value = '';
  const lower = picked?.name.toLowerCase() || '';
  if (picked && !lower.endsWith('.zip') && !(isXlsx && lower.endsWith('.xlsx'))) {
    ctx.setFile(null);
    ctx.setFileError(isXlsx ? 'Only .xlsx or .zip files are supported.' : 'Only .zip files are supported.');
    return;
  }
  // a file over 25 MB is refused here, before it is read or uploaded (every format)
  // (a large .zip is kept: it can still be imported with "Import attachment" off, which leaves its attachments out)
  const tooBig = picked && !isOversizedZip(picked) ? importFileSizeProblem(picked.name, picked.size) : '';
  if (tooBig) {
    ctx.setFile(null);
    ctx.setFileError(tooBig);
    return;
  }
  // a zip of tables is opened now, so one that cannot be imported is refused when it is chosen, not at Next
  // (for Sereni Base, the file is opened the same way, and must hold base.sbase.json)
  const problem = picked ? pickedProblem(ctx, picked) : '';
  const badZip = typeof problem === 'string' ? problem : await problem;
  if (badZip) {
    ctx.setFile(null);
    ctx.setFileError(badZip);
    return;
  }
  ctx.setFileError('');
  ctx.setFile(picked);
};

// The Multiple CSV and the JSON options: several loose files or one .zip (see pickLooseFiles for the rules and the checks)
export const pickLoose = async (ctx: ImportCtx, picked: File[]): Promise<void> => {
  const { looseKind, file, looseFiles } = ctx;
  if (ctx.inputRef.current) ctx.inputRef.current.value = '';
  if (picked.length === 0 || !looseKind) return;
  // a zip is answered at once; loose files are read (to check them) first
  const current = { files: looseFiles, zip: file };
  const result = pickLooseZip(looseKind, picked, current) ?? (await pickLooseFiles(looseKind, picked, current));
  // all the files together may be 25 MB: adding files that would pass it is refused, and the list stays as it was
  const total = result.files.reduce((sum, f) => sum + f.size, 0) + (result.zip?.size ?? 0);
  const tooBig = importTotalSizeProblem(total) || (result.zip ? importFileSizeProblem(result.zip.name, result.zip.size) : '');
  if (tooBig) {
    ctx.setFileError(tooBig);
    return;
  }
  const badZip = result.zip && result.zip !== file ? await zipProblem(ctx, result.zip) : '';
  if (badZip) {
    ctx.setFileError(badZip);
    return;
  }
  if (result.zip && result.zip !== file) {
    await takeZip(ctx, result.zip, looseKind);
    return;
  }
  zipPick += 1;
  ctx.setLooseFiles(result.files);
  ctx.setFile(result.zip);
  ctx.setZipEntries([]);
  ctx.setFileError(result.error);
};

// each pick of a zip has its own number, so the listing of a zip that was replaced meanwhile is not applied
let zipPick = 0;

/**
 * Takes a picked .zip of csv or json files: its table files are listed one by one under it, so the user sees what is in it and
 * can leave files out with their x. Nothing is left out by itself: a file that is not valid is listed too, the review shows its
 * error, and Import Base waits until the user removes it. The zip stays what is uploaded, so its name and its attachments/ go with it.
 */
const takeZip = async (ctx: ImportCtx, zip: File, kind: LooseKind): Promise<void> => {
  // the zip is shown at once; its files are listed under it when they have been read
  const pick = ++zipPick;
  ctx.setLooseFiles([]); ctx.setFile(zip); ctx.setZipEntries([]); ctx.setFileError('');
  const entries = await listZip(zip, kind);
  // not listed (zipProblem already passed it): it stays one file, as before
  if (pick !== zipPick || !entries) return;
  ctx.setZipEntries(entries);
};

/** Leaves one file of the picked zip out of the import: the zip is repacked without it, and the review is read again */
export const removeZipEntry = async (ctx: ImportCtx, name: string): Promise<void> => {
  const zip = ctx.file;
  if (!zip) return;
  const rest = ctx.zipEntries.filter((e) => e.name !== name);
  if (rest.length === 0) {
    // the last file: nothing is left to import, so the zip is dropped
    ctx.setFile(null); ctx.setZipEntries([]); ctx.setFileError('');
    return;
  }
  try {
    const kept = await zipWithout(zip, name);
    ctx.setFile(kept);
    ctx.setZipEntries(rest);
    ctx.setFileError('');
  } catch {
    ctx.setFileError(`${zip.name} could not be read.`);
  }
};

export const removeLoose = (ctx: ImportCtx, index: number): void => {
  const removed = ctx.looseFiles[index];
  ctx.setLooseFiles((prev) => prev.filter((_, i) => i !== index));
  if (removed) ctx.setReviews((prev) => prev.filter((r) => r.file !== removed));
  ctx.setFileError('');
};

const patchedReview = (r: FileReview, fileName: string, key: string, patch: Partial<ImportColumnMapping>): FileReview => {
  if (r.name !== fileName || !r.mappings) return r;
  const before = r.mappings[key];
  return {
    ...r,
    mappings: {
      ...r.mappings,
      [key]: {
        sourceName: before?.sourceName || key,
        include: before?.include ?? true,
        fieldType: before?.fieldType || 'text',
        defaultValue: before?.defaultValue || '',
        ...patch,
      },
    },
  };
};

export const changeMapping = (ctx: ImportCtx, fileName: string, key: string, patch: Partial<ImportColumnMapping>): void => {
  ctx.setReviews((prev) => prev.map((r) => patchedReview(r, fileName, key, patch)));
  ctx.setReviewError('');
};

export const cleanupOf = (ctx: ImportCtx, fileName: string): ImportCleanupOptionsState =>
  ctx.applyToAll ? ctx.sharedCleanup : ctx.cleanupByFile[fileName] ?? NO_CLEANUP;

export const changeCleanup = (ctx: ImportCtx, fileName: string, next: ImportCleanupOptionsState): void => {
  if (ctx.applyToAll) ctx.setSharedCleanup(next);
  else ctx.setCleanupByFile((prev) => ({ ...prev, [fileName]: next }));
};

// Turning "Apply to all tables" on gives every file the switches of the file being looked at; turning it off lets every
// file keep the switches it has now, to be changed on its own
export const changeApplyToAll = (ctx: ImportCtx, value: boolean): void => {
  if (value) {
    ctx.setSharedCleanup(cleanupOf(ctx, ctx.selectedReview));
  } else {
    ctx.setCleanupByFile(Object.fromEntries(ctx.reviews.map((r) => [r.name, ctx.sharedCleanup])));
  }
  ctx.setApplyToAll(value);
};

export const changeSbase = (ctx: ImportCtx, change: (selection: SbaseSelection) => void): void =>
  ctx.setSbase((current) => {
    if (!current) return current;
    const selection = structuredClone(current.selection);
    change(selection);
    return { ...current, selection };
  });

const onJobStarted = (ctx: ImportCtx, id: string, isAttached: boolean, controller: AbortController): void => {
  ctx.jobIdRef.current = id;
  // minimized while the file was still going up: hand the job over now that it exists
  if (!isAttached) {
    trackJob({ id, type: 'import', title: ctx.chosenName });
    controller.abort();
  }
};

const showFailedJob = (ctx: ImportCtx, finished: ImportJob, isAttached: boolean): void => {
  const message = finished.error || 'Import failed';
  if (!isAttached) {
    ctx.toast.error(`Import failed: ${message}`);
    return;
  }
  ctx.setError(message);
  ctx.setProblems(finished.result?.problems || []);
  ctx.setServerLog(finished.result?.error_log || '');
  ctx.setPhase('failed');
};

const importOptions = (ctx: ImportCtx, config?: ImportCsvConfig | SbaseImportConfig) => {
  const { isFlat, includeData } = ctx;
  // With no name typed, a name already used is numbered here (and kept within 50 characters) instead of by the server
  const sourceName = isFlat ? ctx.defaultBaseName : ctx.sbase?.opened.doc.base.title?.trim() ?? '';
  const title = ctx.title.trim() || (sourceName ? numberedName(sourceName, ctx.existingBases) : ctx.title);
  return { title, includeData, includeAttachments: ctx.includeAttachments && !ctx.attachmentsOff, includeAutomations: !isFlat && ctx.includeAutomations, includeSystemColumns: !isFlat && includeData && ctx.includeSystemColumns, format: ctx.format, ...(config ? { config } : {}) };
};

const showFinishedJob = (ctx: ImportCtx, finished: ImportJob, attached: () => boolean): void => {
  if (finished.status !== 'completed') {
    showFailedJob(ctx, finished, attached());
    return;
  }
  ctx.onImported(finished);
  if (!attached()) {
    ctx.toast.success(`“${finished.base_title || 'The base'}” was imported.`);
    return;
  }
  ctx.setJob(finished); ctx.setPercent(100); ctx.setPhase('done');
};

const showImportError = (ctx: ImportCtx, e: any, attached: () => boolean): void => {
  if (isAbort(e)) return;
  if (!attached()) {
    ctx.toast.error(`Import failed: ${e?.message || 'Import failed'}`);
    return;
  }
  ctx.setError(e?.message || 'Import failed');
  ctx.setProblems(e?.problems || []);
  ctx.setPhase('failed');
};

const isAbort = (e: any): boolean => e?.name === 'AbortError';

// A zip over the limit is imported without its attachments: with "Import attachment" on it is refused, in words that say so
const oversizedProblem = (ctx: ImportCtx): string => {
  if (ctx.hasLoose || !isOversizedZip(ctx.file)) return '';
  if (ctx.includeAttachments && !ctx.attachmentsOff) {
    return `The file ${ctx.file!.name} is over ${IMPORT_MAX_BYTES >> 20} MB. Untick "Import attachment" to import it without its attachments.`;
  }
  return '';
};

export const start = async (ctx: ImportCtx, config?: ImportCsvConfig | SbaseImportConfig): Promise<void> => {
  if (!ctx.hasFile || !ctx.workspaceId || ctx.nameError) return;
  let upload: File | File[] = ctx.hasLoose ? ctx.looseFiles : (ctx.file as File);
  if (!ctx.hasLoose && isOversizedZip(ctx.file)) {
    const problem = oversizedProblem(ctx);
    if (problem) { ctx.setFileError(problem); ctx.setReviewError(problem); return; }
    ctx.setPhase('running'); ctx.setPercent(0);
    try {
      const stripped = await stripAttachments(ctx.file as File);
      const tooBig = importFileSizeProblem(stripped.name, stripped.size);
      if (tooBig) { ctx.setPhase('pick'); ctx.setFileError(tooBig); ctx.setReviewError(tooBig); return; }
      upload = stripped;
    } catch {
      ctx.setPhase('pick'); ctx.setFileError('The file could not be read');
      return;
    }
  }
  const controller = new AbortController();
  ctx.abortRef.current = controller;
  ctx.jobIdRef.current = null;
  const runId = ++ctx.runCounter.current;
  ctx.attachedRun.current = runId;
  const attached = () => ctx.attachedRun.current === runId;
  ctx.setPhase('running'); ctx.setPercent(0); ctx.setError(''); ctx.setProblems([]); ctx.setServerLog('');
  try {
    const finished = await importBaseFromSbase(
      ctx.workspaceId,
      upload,
      importOptions(ctx, config),
      (value) => { if (attached()) ctx.setPercent(value); },
      controller.signal,
      (started) => onJobStarted(ctx, started.id, attached(), controller),
    );
    showFinishedJob(ctx, finished, attached);
  } catch (e: any) {
    showImportError(ctx, e, attached);
  }
};

// Import Base of the review: every file must be read, and keep at least one column; the columns chosen go to the server
export const importReviewed = (ctx: ImportCtx): void => {
  const { reviews, file } = ctx;
  if (reviews.some((r) => r.status !== 'ready')) {
    ctx.setReviewError(file ? 'Wait until the file has been read, or go back and choose another one.' : 'Wait until every file has been read, or go back and remove the file that cannot be read.');
    return;
  }
  const config: ImportCsvConfig = { tables: {} };
  for (const r of reviews) {
    const titleProblem = findColumnTitleProblem(r.preview, r.mappings ?? {});
    if (titleProblem) {
      ctx.setSelectedReview(r.name);
      ctx.setReviewError(`${r.name}: ${titleProblem}`);
      return;
    }
    const columns = buildImportColumns(r.preview, r.mappings ?? {});
    if (columns.length === 0) {
      ctx.setSelectedReview(r.name);
      ctx.setReviewError(`Please include at least one column of ${r.name} before importing.`);
      return;
    }
    config.tables[r.name] = { columns, settings: buildCleanupSettings(cleanupOf(ctx, r.name)) };
  }
  void start(ctx, config);
};

export const nextStep = (ctx: ImportCtx): void => {
  const oversized = oversizedProblem(ctx);
  if (oversized) {
    ctx.setFileError(oversized);
    return;
  }
  if (ctx.hasLoose) startReview(ctx);
  else if (ctx.looseXlsx) startExcelReview(ctx);
  else if (ctx.zipReview) void startZipReview(ctx);
  else if (!ctx.isFlat) void startSbaseReview(ctx);
  else void start(ctx);
};

/** The handlers the views call: each works on the state of the render it was made in */
export interface ImportHandlers {
  close: () => void;
  pickFile: (picked: File | null) => Promise<void>;
  pickLoose: (picked: File[]) => Promise<void>;
  removeLoose: (index: number) => void;
  removeZipEntry: (name: string) => Promise<void>;
  changeMapping: (fileName: string, key: string, patch: Partial<ImportColumnMapping>) => void;
  cleanupOf: (fileName: string) => ImportCleanupOptionsState;
  changeCleanup: (fileName: string, next: ImportCleanupOptionsState) => void;
  changeApplyToAll: (value: boolean) => void;
  importReviewed: () => void;
  changeSbase: (change: (selection: SbaseSelection) => void) => void;
  start: (config?: ImportCsvConfig | SbaseImportConfig) => Promise<void>;
  nextStep: () => void;
}

export const makeHandlers = (ctx: ImportCtx): ImportHandlers => ({
  close: () => closeModal(ctx),
  pickFile: (picked) => pickFile(ctx, picked),
  pickLoose: (picked) => pickLoose(ctx, picked),
  removeLoose: (index) => removeLoose(ctx, index),
  removeZipEntry: (name) => removeZipEntry(ctx, name),
  changeMapping: (fileName, key, patch) => changeMapping(ctx, fileName, key, patch),
  cleanupOf: (fileName) => cleanupOf(ctx, fileName),
  changeCleanup: (fileName, next) => changeCleanup(ctx, fileName, next),
  changeApplyToAll: (value) => changeApplyToAll(ctx, value),
  importReviewed: () => importReviewed(ctx),
  changeSbase: (change) => changeSbase(ctx, change),
  start: (config) => start(ctx, config),
  nextStep: () => nextStep(ctx),
});
