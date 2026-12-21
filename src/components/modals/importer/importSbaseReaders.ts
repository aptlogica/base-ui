// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { formatFileSizeKb } from './importFileSize';
import { buildImportPreviewStreaming, buildInitialMappings } from './importPreviewBuilder';
import { readWorkbookPreviews } from './importExcelPreview';
import { jsonTableName, readJsonPreview } from './importJsonPreview';
import { openZipTables, type ZipKind } from './zipEntries';
import { openSbase } from './sbaseFile';
import { initialSelection } from './sbaseSelection';
import type { FileReview } from './ImportCsvReview';
import type { ImportCtx, Setter } from './importSbaseCtx';

type OpenZip = Awaited<ReturnType<typeof openZipTables>>;
type Sheets = Awaited<ReturnType<typeof readWorkbookPreviews>>;

const isAbortError = (e: any): boolean => e?.name === 'AbortError';

const updateByFile = (setReviews: Setter<FileReview[]>) => (f: File, patch: Partial<FileReview>) =>
  setReviews((prev) => prev.map((r) => (r.file === f ? { ...r, ...patch } : r)));

const updateByName = (setReviews: Setter<FileReview[]>) => (name: string, patch: Partial<FileReview>) =>
  setReviews((prev) => prev.map((r) => (r.name === name ? { ...r, ...patch } : r)));

// a new read replaces the one that ran: the old one is stopped
const newReadController = (ctx: ImportCtx): AbortController => {
  ctx.readAbortRef.current?.abort();
  const controller = new AbortController();
  ctx.readAbortRef.current = controller;
  return controller;
};

const readingPlaceholder = (file: File): FileReview => ({ file, name: file.name, size: 0, detail: formatFileSizeKb(file.size), status: 'reading', bytesRead: 0 });

const sheetReviews = (file: File, sheets: Sheets): FileReview[] => sheets.map(({ name, preview }) => ({
  file, name, size: 0, bytesRead: 0, status: 'ready', preview, mappings: buildInitialMappings(preview),
  detail: `${(preview.totalRows ?? preview.rows.length).toLocaleString()} rows`,
}));

const loosePlaceholder = (ctx: ImportCtx, f: File): FileReview =>
  ({ file: f, name: ctx.isJson ? jsonTableName(f.name) : f.name, size: f.size, detail: formatFileSizeKb(f.size), status: 'reading', bytesRead: 0 });

const keepOrFirst = (next: FileReview[]) => (current: string): string => {
  if (next.some((r) => r.name === current)) return current;
  return next[0]?.name ?? '';
};

const readLooseFiles = async (ctx: ImportCtx, toRead: File[], controller: AbortController): Promise<void> => {
  const update = updateByFile(ctx.setReviews);
  for (const f of toRead) {
    try {
      const preview = ctx.isJson
        ? await readJsonPreview(f, { signal: controller.signal })
        : await buildImportPreviewStreaming(f, {
            signal: controller.signal,
            onProgress: (bytesRead) => update(f, { bytesRead }),
          });
      update(f, { status: 'ready', bytesRead: f.size, preview, mappings: buildInitialMappings(preview) });
    } catch (e: any) {
      if (isAbortError(e)) return;
      update(f, { status: 'error', error: e?.message || 'Failed to read the file' });
    }
  }
};

// Next: every loose file is read for its review (a csv in pieces, any size; a json whole); the files that were already read are kept
export const startReview = (ctx: ImportCtx): void => {
  ctx.setReviewError('');
  const known = new Map(ctx.reviews.map((r) => [r.file, r]));
  // a csv file is a table named by its file name; a json file by its file name without the extension (as the server names it)
  const next: FileReview[] = ctx.looseFiles.map((f) => known.get(f) ?? loosePlaceholder(ctx, f));
  ctx.setReviews(next);
  ctx.setSelectedReview(keepOrFirst(next));
  ctx.setStep('review');

  const toRead = next.filter((r) => r.status === 'reading').map((r) => r.file);
  if (toRead.length === 0) return;
  const controller = newReadController(ctx);
  void readLooseFiles(ctx, toRead, controller);
};

const readExcel = async (ctx: ImportCtx, file: File, controller: AbortController, placeholder: FileReview): Promise<void> => {
  try {
    const sheets = await readWorkbookPreviews(file, { signal: controller.signal });
    const next = sheetReviews(file, sheets);
    ctx.setReviews(next);
    ctx.setSelectedReview(next[0]?.name ?? '');
  } catch (e: any) {
    if (isAbortError(e)) return;
    ctx.setReviews([{ ...placeholder, status: 'error', error: e?.message || 'Failed to read the workbook' }]);
  }
};

// Next, for a workbook: it is read in the browser (the library is loaded now), and each of its sheets becomes a table of the
// review. The workbook is read whole, so the tabs appear together when it is done. Going back and forth keeps what was read.
export const startExcelReview = (ctx: ImportCtx): void => {
  const { file } = ctx;
  if (!file) return;
  ctx.setReviewError('');
  ctx.setStep('review');
  if (ctx.reviews.length > 0) return;
  const controller = newReadController(ctx);
  const placeholder = readingPlaceholder(file);
  ctx.setReviews([placeholder]);
  ctx.setSelectedReview(file.name);
  void readExcel(ctx, file, controller, placeholder);
};

// Says why a zip of tables cannot be imported (no file of the format in it, not a zip...)
export const zipReadMessage = (name: string, e: any): string => {
  const reason = String(e?.message || 'it is not a valid zip file').replace(/^the zip has no (.+ file)$/, 'it does not contain a $1');
  return `The file ${name} cannot be read because ${reason}. Please select a different file.`;
};

const readZipWorkbook = async (ctx: ImportCtx, zip: OpenZip, controller: AbortController): Promise<void> => {
  const book = await zip.open(zip.names[0]);
  const sheets = await readWorkbookPreviews(book, { signal: controller.signal, attachmentPaths: zip.attachmentPaths });
  const next = sheetReviews(book, sheets);
  ctx.setReviews(next);
  ctx.setSelectedReview(next[0]?.name ?? '');
};

// reads one entry of the zip into its table of the review; false stops the reading of the others
const readZipEntry = async (ctx: ImportCtx, zip: OpenZip, i: number, name: string, controller: AbortController): Promise<boolean> => {
  const update = updateByName(ctx.setReviews);
  try {
    const f = await zip.open(zip.names[i]);
    if (controller.signal.aborted) return false;
    update(name, { file: f, size: f.size, detail: formatFileSizeKb(f.size) });
    const preview = ctx.isJson
      ? await readJsonPreview(f, { signal: controller.signal, attachmentPaths: zip.attachmentPaths })
      : await buildImportPreviewStreaming(f, { signal: controller.signal, attachmentPaths: zip.attachmentPaths, onProgress: (bytesRead) => update(name, { bytesRead }) });
    update(name, { status: 'ready', bytesRead: f.size, preview, mappings: buildInitialMappings(preview) });
    return true;
  } catch (e: any) {
    if (isAbortError(e)) return false;
    update(name, { status: 'error', error: e?.message || 'Failed to read the file' });
    return true;
  }
};

const readZipTables = async (ctx: ImportCtx, zip: OpenZip, file: File, controller: AbortController): Promise<void> => {
  const tableName = (entry: string) => (ctx.isJson ? jsonTableName(entry) : entry);
  const names = zip.names.map(tableName);
  // the settings are keyed by the table name, so two entries that give the same name could not be told apart
  if (new Set(names).size !== names.length) throw new Error('two files in the zip give the same table name: rename one of them');
  const initial: FileReview[] = zip.names.map((_entry, i) => ({ file, name: names[i], size: 0, detail: '', status: 'reading', bytesRead: 0 }));
  ctx.setReviews(initial);
  ctx.setSelectedReview(names[0]);
  for (let i = 0; i < zip.names.length; i += 1) {
    if (!(await readZipEntry(ctx, zip, i, names[i], controller))) return;
  }
};

const readZip = async (ctx: ImportCtx, zip: OpenZip, file: File, controller: AbortController, placeholder: FileReview): Promise<void> => {
  try {
    if (ctx.isXlsx) {
      await readZipWorkbook(ctx, zip, controller);
      return;
    }
    await readZipTables(ctx, zip, file, controller);
  } catch (e: any) {
    if (isAbortError(e)) return;
    ctx.setReviews([{ ...placeholder, status: 'error', error: e?.message || 'Failed to read the zip' }]);
  }
};

// Next, for a .zip: it is opened in the browser, and each .csv or .json in it (or each sheet of its one workbook) becomes a table
// of the review, as for loose files. The tables are keyed as the server reads them: a csv by its path in the zip, a json by its
// name without the extension, a sheet by its name. The zip itself is what is uploaded, so its attachments travel with it.
export const startZipReview = async (ctx: ImportCtx): Promise<void> => {
  const { file } = ctx;
  if (!file) return;
  ctx.setReviewError('');
  if (ctx.reviews.length > 0) { ctx.setStep('review'); return; }
  // the zip is opened first (only its list of entries is read), so a zip that cannot be imported is told here, on the file page, as for Sereni Base
  let zip: OpenZip;
  try {
    zip = await openZipTables(file, ctx.format as ZipKind);
  } catch (e: any) {
    ctx.setFileError(zipReadMessage(file.name, e));
    return;
  }
  ctx.setFileError('');
  ctx.setStep('review');
  const controller = newReadController(ctx);
  const placeholder = readingPlaceholder(file);
  ctx.setReviews([placeholder]);
  ctx.setSelectedReview(file.name);
  void readZip(ctx, zip, file, controller, placeholder);
};

// Next (Sereni Base): the file is opened in the browser (only base.sbase.json of a zip is unpacked) for the review
export const startSbaseReview = async (ctx: ImportCtx): Promise<void> => {
  const { file, sbase, sbaseRead } = ctx;
  if (!file || ctx.sbaseReading) return;
  if (sbase) { ctx.setReviewError(''); ctx.setStep('review'); return; }
  const run = ++sbaseRead.current;
  ctx.setSbaseReading(true);
  ctx.setFileError('');
  try {
    // the file was opened when it was chosen: it is read once
    const cached = ctx.sbaseOpened.current;
    const opened = cached?.file === file ? cached.opened : await openSbase(file);
    if (run !== sbaseRead.current) return;
    ctx.setSbase({ opened, selection: initialSelection(opened.doc) });
    ctx.setSelectedSbaseTable(opened.doc.schema.tables[0]?.key ?? '');
    ctx.setReviewError('');
    ctx.setStep('review');
  } catch (e: any) {
    if (run !== sbaseRead.current) return;
    ctx.setFileError(e?.message || 'The file could not be read');
  } finally {
    if (run === sbaseRead.current) ctx.setSbaseReading(false);
  }
};
