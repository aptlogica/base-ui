// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useRef, useState } from 'react';
import { useToast } from '../common/Toast';
import { ArrowLeft, X, Minus, Upload, FileArchive, FileText, Loader2, HelpCircle } from 'lucide-react';
import { importBaseFromSbase, type ExportFormat, type ImportJob } from '../../service/baseExportService';
import { isNameDuplicate, validateBaseName, type ExistingItem } from '../../utils/nameValidation';
import { InfoTip } from './InfoTip';
import { ImportSuccessModal, type ImportSuccessSummary } from './importer/ImportSuccessModal';
import { CSV_DIALOG_SIZE, CSV_IMPORT_SUBTITLE, CSV_IMPORT_TITLE } from './importer/CsvModeRadio';
import { pickLooseFiles, pickLooseZip, type LooseKind } from './importer/looseFileCheck';
import { findColumnTitleProblem } from './importer/importColumnTitle';
import { ImportCsvReview, type FileReview } from './importer/ImportCsvReview';
import { buildCleanupSettings, buildImportColumns } from './importer/importPayload';
import type { ImportCleanupOptionsState } from './importer/ImportCleanupOptions';
import { formatFileSizeKb, importFileSizeProblem, importTotalSizeProblem, IMPORT_MAX_LABEL } from './importer/importFileSize';
import { buildImportPreviewStreaming, buildInitialMappings } from './importer/importPreviewBuilder';
import { readWorkbookPreviews } from './importer/importExcelPreview';
import { jsonTableName, readJsonPreview } from './importer/importJsonPreview';
import { openZipTables, type ZipKind } from './importer/zipEntries';
import { openSbase, type OpenedSbase } from './importer/sbaseFile';
import { includeSbaseField, initialSelection, resolveSelection, selectionToConfig, type SbaseImportConfig, type SbaseSelection } from './importer/sbaseSelection';
import { summarizeSbase } from './importer/sbasePreview';
import { SbaseReviewFooter } from './importer/SbaseReviewFooter';
import { ImportSbaseReview } from './importer/ImportSbaseReview';
import type { ImportColumnMapping, ImportCsvConfig } from './importer/ImportTypes';
import { buildFailedImportLog } from './importer/importErrorLog';
import { announceJobInBackground, trackJob } from '../../service/jobsEvents';

const NO_CLEANUP: ImportCleanupOptionsState = { removeDuplicateRecords: false, trimExtraSpaces: false, removeEmptyRows: false };

interface ImportSbaseModalProps {
  isOpen: boolean;
  workspaceId: string;
  /** The bases of the workspace: a name typed for the new base must not be one of them */
  existingBases?: ExistingItem[];
  onClose: () => void;
  /** Called once the new base exists (so the list can refresh) */
  onImported: (job: ImportJob) => void;
  /** sbase (default), csv (a .zip of .csv files, one table per file) xlsx (an .xlsx workbook, one table per sheet, or a
   * .zip of one) or json (a .zip of .json files, one table per file, or one .json file). A csv, xlsx or json has no triggers or
   * system columns. */
  format?: ExportFormat;
  /** Optional: shown under the header before a file is imported (the CSV Single / Multiple radio) */
  modeSwitcher?: React.ReactNode;
  /** The file step of the one CSV import dialog (its title, subtitle and size) */
  csvDialog?: boolean;
  /** Optional: shows a back arrow while a file is being chosen, to go back to the choice of what to import */
  onBack?: () => void;
}

// "Sales.csv.zip", "Sales.zip", "Sales.csv", "Sales.xlsx" and "Sales.json" all give "Sales"
const baseNameFromFile = (fileName: string): string => {
  const name = fileName.replace(/\\/g, '/').split('/').pop() || '';
  return name.replace(/\.(csv|xlsx|json)\.zip$/i, '').replace(/\.(zip|csv|xlsx|json)$/i, '').trim();
};

const looseKindFor = (format: ExportFormat): LooseKind | null => {
  if (format === 'csv') return 'csv';
  if (format === 'json') return 'json';
  return null;
};

const dialogLabelFor = (format: ExportFormat): string => {
  if (format === 'csv') return 'Import Sereni Base CSV';
  if (format === 'xlsx') return 'Import Sereni Base Excel';
  if (format === 'json') return 'Import Sereni Base JSON';
  return 'Import Sereni Base';
};

const dialogSubtitle = (format: ExportFormat): string => {
  if (format === 'csv') return 'Create a new base from a .zip of CSV files.';
  if (format === 'xlsx') return 'Create a new base from an .xlsx file or a .zip of it.';
  if (format === 'json') return 'Create a new base from .json files or a .zip of them.';
  return 'Create a new base from a .sbase.zip file.';
};

const acceptFor = (format: ExportFormat): string => {
  if (format === 'csv') return '.csv,.zip';
  if (format === 'xlsx') return '.xlsx,.zip';
  if (format === 'json') return '.json,.zip';
  return '.zip';
};

const pickDialogSize = (csvPick: boolean, fixedPick: boolean): string => {
  if (csvPick) return CSV_DIALOG_SIZE;
  return fixedPick ? PICK_DIALOG_SIZE : '';
};

const bodyClassFor = (csvPick: boolean, fixedPick: boolean): string => {
  if (csvPick) return 'p-4 flex-1 overflow-y-auto';
  return fixedPick ? 'p-6 flex-1 min-h-0 overflow-y-auto' : 'p-6';
};

const renderDropIcon = (hasFile: boolean, hasLoose: boolean): React.ReactNode => {
  if (hasFile) return <FileArchive className="w-6 h-6 text-green-600" />;
  if (hasLoose) return <FileText className="w-6 h-6 text-green-600" />;
  return <Upload className="w-6 h-6 text-gray-600" />;
};

const emptyDropHint = (looseKind: LooseKind | null, isXlsx: boolean): string => {
  if (looseKind) return `Several .${looseKind} files, or one .zip of .${looseKind} files`;
  return isXlsx ? 'Only an .xlsx file or a .zip of it is supported' : 'Only .zip files are supported';
};

const helpIconColorFor = (nameError: string, typedName: string): string => {
  if (nameError && typedName) return 'text-red-500';
  return typedName.length >= 3 ? 'text-green-600' : 'text-gray-400';
};

const attachmentTipFor = ({ hasLoose, looseLabel, isFlat, includeData }: { hasLoose: boolean; looseLabel: string; isFlat: boolean; includeData: boolean }): string => {
  if (hasLoose) return `${looseLabel} files carry no attachments. Use a .zip with an attachments folder to import them.`;
  return isFlat && !includeData ? 'Needs table data.' : 'Restores the uploaded files.';
};

const emptyNameHint = (defaultBaseName: string, nameUsed: string, isFlat: boolean): string => {
  if (defaultBaseName) return `Leave empty to use “${nameUsed}”.`;
  return isFlat ? 'Leave empty to use the file name.' : 'If left empty, the base is created with the name stored in the .zip file.';
};

const renderNameMessage = ({ nameError, nameErrorFromFile, fileNameProblem, defaultBaseName, nameUsed, isFlat }: { nameError: string; nameErrorFromFile: boolean; fileNameProblem: string; defaultBaseName: string; nameUsed: string; isFlat: boolean }): React.ReactNode => {
  if (nameError && !nameErrorFromFile) return <p className="text-xs text-red-600" role="alert">{nameError}</p>;
  if (fileNameProblem) {
    return <p className={`text-xs ${nameErrorFromFile ? 'text-red-600' : 'text-secondary'}`} role={nameErrorFromFile ? 'alert' : undefined}>{fileNameProblem}</p>;
  }
  return <p className="text-xs text-secondary">{emptyNameHint(defaultBaseName, nameUsed, isFlat)}</p>;
};

const nextButtonLabel = (sbaseReading: boolean, isNext: boolean): string => {
  if (sbaseReading) return 'Reading…';
  return isNext ? 'Next' : 'Import Base';
};

const failedSubtitle = (withProblems: boolean, chosenName: string | undefined, error: string): string => {
  if (withProblems) {
    const prefix = chosenName ? `${chosenName}: ` : '';
    return `${prefix}${error}`;
  }
  const of = chosenName ? ` of "${chosenName}"` : '';
  return `Your import${of} did not finish.`;
};

const defaultBaseNameFor = (isFlat: boolean, severalLoose: boolean, looseLabel: string, fileName: string): string => {
  if (!isFlat) return '';
  return severalLoose ? `Imported ${looseLabel}` : baseNameFromFile(fileName);
};

const checkBaseName = (typedName: string, title: string, existingBases: ExistingItem[], isFlat: boolean, defaultBaseName: string) => {
  if (typedName) return validateBaseName(title, existingBases);
  if (isFlat && defaultBaseName) return validateBaseName(defaultBaseName, []);
  return { isValid: true as const, error: undefined };
};

const fileNameLengthWord = (name: string): string => (name.trim().length < 3 ? 'shorter than 3' : 'longer than 50');

// the name the base will get when none is typed: the name of the file, numbered when a base already has it
const numberedName = (defaultBaseName: string, existingBases: ExistingItem[]): string => {
  let used = defaultBaseName;
  let n = 2;
  while (used && isNameDuplicate(used, existingBases)) {
    used = `${defaultBaseName} (${n})`;
    n += 1;
  }
  return used;
};

type Phase = 'pick' | 'running' | 'done' | 'failed';

// What the server is doing at this percent (the import job reports 0..100)
const stageLabel = (percent: number): string => {
  if (percent < 5) return 'Reading the file…';
  if (percent < 40) return 'Creating tables and fields…';
  if (percent < 90) return 'Importing rows…';
  return 'Finishing up…';
};

// One size for every import dialog (Sereni Base, Excel, JSON and CSV) while a file is chosen
const PICK_DIALOG_SIZE = CSV_DIALOG_SIZE;

export const ImportSbaseModal: React.FC<ImportSbaseModalProps> = ({ isOpen, workspaceId, existingBases = [], onClose, onImported, format = 'sbase', modeSwitcher, csvDialog = false, onBack }) => {
  const isCsv = format === 'csv';
  const isXlsx = format === 'xlsx';
  const isJson = format === 'json';
  const isFlat = isCsv || isXlsx || isJson;
  // the kind of loose files this format takes several of (see looseFileCheck.ts); null for the others
  const looseKind = looseKindFor(format);
  const looseLabel = isJson ? 'JSON' : 'CSV';
  const [file, setFile] = useState<File | null>(null);
  // a csv or a json import also takes several loose files (instead of a zip): they are listed here, and file stays empty
  const [looseFiles, setLooseFiles] = useState<File[]>([]);
  // The Multiple CSV and the JSON options have a second step that reviews each loose file: the columns to import and their settings
  const [step, setStep] = useState<'pick' | 'review'>('pick');
  const [reviews, setReviews] = useState<FileReview[]>([]);
  const [selectedReview, setSelectedReview] = useState('');
  const [reviewError, setReviewError] = useState('');
  // The Sereni Base option has a review too: the file opened in the browser, and what the user chose in it
  const [sbase, setSbase] = useState<{ opened: OpenedSbase; selection: SbaseSelection } | null>(null);
  const [sbaseReading, setSbaseReading] = useState(false);
  // a row with a value that does not fit the new type of a field is skipped (true) or stops the import (false)
  const [selectedSbaseTable, setSelectedSbaseTable] = useState('');
  // each read of a file has its own number: a read that was left (another file, Cancel) is not shown when it ends
  const sbaseRead = useRef(0);
  const sbaseOpened = useRef<{ file: File; opened: OpenedSbase } | null>(null);
  // The cleaning switches of the review: one set for every file while "Apply to all tables" is on, otherwise one per file
  const [applyToAll, setApplyToAll] = useState(true);
  const [sharedCleanup, setSharedCleanup] = useState<ImportCleanupOptionsState>(NO_CLEANUP);
  const [cleanupByFile, setCleanupByFile] = useState<Record<string, ImportCleanupOptionsState>>({});
  const readAbortRef = useRef<AbortController | null>(null);

  // Choosing another workbook or zip (or none) throws away what was read of the one before
  useEffect(() => {
    if (!isFlat) {
      // Sereni Base: another file (or none) starts the review again
      sbaseRead.current += 1;
      setSbase(null);
      setSbaseReading(false);
      setStep('pick');
      return;
    }
    readAbortRef.current?.abort();
    setReviews([]);
    setSelectedReview('');
    setStep('pick');
  }, [file, isFlat]);
  const [title, setTitle] = useState('');
  const [includeData, setIncludeData] = useState(true);
  const [includeAttachments, setIncludeAttachments] = useState(true);
  const [includeAutomations, setIncludeAutomations] = useState(false);
  const [includeSystemColumns, setIncludeSystemColumns] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState('');
  const [phase, setPhase] = useState<Phase>('pick');
  const [percent, setPercent] = useState(0);
  const [job, setJob] = useState<ImportJob | null>(null);
  const [error, setError] = useState('');
  const [problems, setProblems] = useState<string[]>([]);
  // the error log the server wrote for a failed job; an import refused at once has none, and the log is written here
  const [serverLog, setServerLog] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  // the job of the import that runs, once the server has started it
  const jobIdRef = useRef<string | null>(null);
  const toast = useToast();
  // Every import is followed by its own run. Only the run the dialog shows is "attached"; closing the dialog while an
  // import runs detaches it: it carries on in the background and a message tells the result, and the dialog is free
  // for another import.
  const runCounter = useRef(0);
  const attachedRun = useRef<number | null>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    readAbortRef.current?.abort(); sbaseRead.current += 1; setSbase(null); setSbaseReading(false); setSelectedSbaseTable(''); setStep('pick'); setReviews([]); setSelectedReview(''); setReviewError(''); setApplyToAll(true); setSharedCleanup(NO_CLEANUP); setCleanupByFile({});
    setFile(null); setLooseFiles([]); setTitle(''); setIncludeData(true); setIncludeAttachments(true); setIncludeAutomations(false); setIncludeSystemColumns(false); setDragging(false); setFileError(''); setPhase('pick'); setPercent(0); setJob(null); setError(''); setProblems([]);;
  };

  // The Jobs panel follows the import from now on: it is tracked there, and this dialog stops asking the server for it
  const handOverToJobsPanel = () => {
    const id = jobIdRef.current;
    if (!id) return;
    trackJob({ id, type: 'import', title: chosenName });
    abortRef.current?.abort();
  };

  // While an import runs on the server, closing the dialog detaches it and clears the form, so another import can be
  // started; the import itself carries on. Otherwise the dialog is just closed and cleared.
  const close = () => {
    if (phase === 'running') {
      attachedRun.current = null;
      announceJobInBackground('import');
      // The Jobs panel follows the job from here, so this dialog stops asking for it. Before the server has answered
      // there is no job yet: the upload carries on, and the job is handed over when it starts (see onJobStarted).
      handOverToJobsPanel();
      resetForm();
      onClose();
      return;
    }
    abortRef.current?.abort();
    resetForm();
    onClose();
  };

  // Says why a zip of tables cannot be imported (no file of the format in it, not a zip...), or '' when it can. Only its list of entries is read.
  const zipReadMessage = (name: string, e: any) => {
    const reason = String(e?.message || 'it is not a valid zip file').replace(/^the zip has no (.+ file)$/, 'it does not contain a $1');
    return `The file ${name} cannot be read because ${reason}. Please select a different file.`;
  };
  const zipProblem = async (zip: File): Promise<string> => {
    try {
      await openZipTables(zip, format as ZipKind);
      return '';
    } catch (e: any) {
      return zipReadMessage(zip.name, e);
    }
  };

  const sbaseProblem = async (picked: File): Promise<string> => {
    try {
      sbaseOpened.current = { file: picked, opened: await openSbase(picked) };
      return '';
    } catch (e: any) {
      return e?.message || 'The file could not be read';
    }
  };

  // returns '' (not a promise) when there is nothing to open, so choosing a file stays synchronous then
  const pickedProblem = (picked: File): Promise<string> | string => {
    if (!isFlat) return sbaseProblem(picked);
    if (picked.name.toLowerCase().endsWith('.zip')) return zipProblem(picked);
    return '';
  };

  // Only a .zip can be imported (an export is always one), or for xlsx an .xlsx workbook, as well
  const pickFile = async (picked: File | null) => {
    if (inputRef.current) inputRef.current.value = '';
    const lower = picked?.name.toLowerCase() || '';
    if (picked && !lower.endsWith('.zip') && !(isXlsx && lower.endsWith('.xlsx'))) {
      setFile(null);
      setFileError(isXlsx ? 'Only .xlsx or .zip files are supported.' : 'Only .zip files are supported.');
      return;
    }
    // a file over 25 MB is refused here, before it is read or uploaded (every format)
    const tooBig = picked ? importFileSizeProblem(picked.name, picked.size) : '';
    if (tooBig) {
      setFile(null);
      setFileError(tooBig);
      return;
    }
    // a zip of tables is opened now, so one that cannot be imported is refused when it is chosen, not at Next
    // (for Sereni Base, the file is opened the same way, and must hold base.sbase.json)
    const problem = picked ? pickedProblem(picked) : '';
    const badZip = typeof problem === 'string' ? problem : await problem;
    if (badZip) {
      setFile(null);
      setFileError(badZip);
      return;
    }
    setFileError('');
    setFile(picked);
  };

  // The Multiple CSV and the JSON options: several loose files or one .zip (see pickLooseFiles for the rules and the checks)
  const pickLoose = async (picked: File[]) => {
    if (inputRef.current) inputRef.current.value = '';
    if (picked.length === 0 || !looseKind) return;
    // a zip is answered at once; loose files are read (to check them) first
    const current = { files: looseFiles, zip: file };
    const result = pickLooseZip(looseKind, picked, current) ?? (await pickLooseFiles(looseKind, picked, current));
    // all the files together may be 25 MB: adding files that would pass it is refused, and the list stays as it was
    const total = result.files.reduce((sum, f) => sum + f.size, 0) + (result.zip?.size ?? 0);
    const tooBig = importTotalSizeProblem(total) || (result.zip ? importFileSizeProblem(result.zip.name, result.zip.size) : '');
    if (tooBig) {
      setFileError(tooBig);
      return;
    }
    const badZip = result.zip && result.zip !== file ? await zipProblem(result.zip) : '';
    if (badZip) {
      setFileError(badZip);
      return;
    }
    setLooseFiles(result.files);
    setFile(result.zip);
    setFileError(result.error);
  };

  const removeLoose = (index: number) => {
    const removed = looseFiles[index];
    setLooseFiles((prev) => prev.filter((_, i) => i !== index));
    if (removed) setReviews((prev) => prev.filter((r) => r.file !== removed));
    setFileError('');
  };

  // Next: every loose file is read for its review (a csv in pieces, any size; a json whole); the files that were already read are kept
  const startReview = () => {
    setReviewError('');
    const known = new Map(reviews.map((r) => [r.file, r]));
    // a csv file is a table named by its file name; a json file by its file name without the extension (as the server names it)
    const next: FileReview[] = looseFiles.map((f) => known.get(f) ?? { file: f, name: isJson ? jsonTableName(f.name) : f.name, size: f.size, detail: formatFileSizeKb(f.size), status: 'reading', bytesRead: 0 });
    setReviews(next);
    setSelectedReview((current) => (next.some((r) => r.name === current) ? current : next[0]?.name ?? ''));
    setStep('review');

    const toRead = next.filter((r) => r.status === 'reading').map((r) => r.file);
    if (toRead.length === 0) return;
    readAbortRef.current?.abort();
    const controller = new AbortController();
    readAbortRef.current = controller;
    const update = (f: File, patch: Partial<FileReview>) =>
      setReviews((prev) => prev.map((r) => (r.file === f ? { ...r, ...patch } : r)));
    void (async () => {
      for (const f of toRead) {
        try {
          const preview = isJson
            ? await readJsonPreview(f, { signal: controller.signal })
            : await buildImportPreviewStreaming(f, {
                signal: controller.signal,
                onProgress: (bytesRead) => update(f, { bytesRead }),
              });
          update(f, { status: 'ready', bytesRead: f.size, preview, mappings: buildInitialMappings(preview) });
        } catch (e: any) {
          if (e?.name === 'AbortError') return;
          update(f, { status: 'error', error: e?.message || 'Failed to read the file' });
        }
      }
    })();
  };

  // Next, for a workbook: it is read in the browser (the library is loaded now), and each of its sheets becomes a table of the
  // review. The workbook is read whole, so the tabs appear together when it is done. Going back and forth keeps what was read.
  const startExcelReview = () => {
    if (!file) return;
    setReviewError('');
    setStep('review');
    if (reviews.length > 0) return;
    readAbortRef.current?.abort();
    const controller = new AbortController();
    readAbortRef.current = controller;
    const placeholder: FileReview = { file, name: file.name, size: 0, detail: formatFileSizeKb(file.size), status: 'reading', bytesRead: 0 };
    setReviews([placeholder]);
    setSelectedReview(file.name);
    void (async () => {
      try {
        const sheets = await readWorkbookPreviews(file, { signal: controller.signal });
        const next: FileReview[] = sheets.map(({ name, preview }) => ({
          file, name, size: 0, bytesRead: 0, status: 'ready', preview, mappings: buildInitialMappings(preview),
          detail: `${(preview.totalRows ?? preview.rows.length).toLocaleString()} rows`,
        }));
        setReviews(next);
        setSelectedReview(next[0]?.name ?? '');
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
        setReviews([{ ...placeholder, status: 'error', error: e?.message || 'Failed to read the workbook' }]);
      }
    })();
  };

  // Next, for a .zip: it is opened in the browser, and each .csv or .json in it (or each sheet of its one workbook) becomes a table
  // of the review, as for loose files. The tables are keyed as the server reads them: a csv by its path in the zip, a json by its
  // name without the extension, a sheet by its name. The zip itself is what is uploaded, so its attachments travel with it.
  const startZipReview = async () => {
    if (!file) return;
    setReviewError('');
    if (reviews.length > 0) { setStep('review'); return; }
    // the zip is opened first (only its list of entries is read), so a zip that cannot be imported is told here, on the file page, as for Sereni Base
    let zip: Awaited<ReturnType<typeof openZipTables>>;
    try {
      zip = await openZipTables(file, format as ZipKind);
    } catch (e: any) {
      setFileError(zipReadMessage(file.name, e));
      return;
    }
    setFileError('');
    setStep('review');
    readAbortRef.current?.abort();
    const controller = new AbortController();
    readAbortRef.current = controller;
    const placeholder: FileReview = { file, name: file.name, size: 0, detail: formatFileSizeKb(file.size), status: 'reading', bytesRead: 0 };
    setReviews([placeholder]);
    setSelectedReview(file.name);
    const update = (name: string, patch: Partial<FileReview>) =>
      setReviews((prev) => prev.map((r) => (r.name === name ? { ...r, ...patch } : r)));
    void (async () => {
      try {
        if (isXlsx) {
          const book = await zip.open(zip.names[0]);
          const sheets = await readWorkbookPreviews(book, { signal: controller.signal, attachmentPaths: zip.attachmentPaths });
          const next: FileReview[] = sheets.map(({ name, preview }) => ({
            file: book, name, size: 0, bytesRead: 0, status: 'ready', preview, mappings: buildInitialMappings(preview),
            detail: `${(preview.totalRows ?? preview.rows.length).toLocaleString()} rows`,
          }));
          setReviews(next);
          setSelectedReview(next[0]?.name ?? '');
          return;
        }
        const tableName = (entry: string) => (isJson ? jsonTableName(entry) : entry);
        const names = zip.names.map(tableName);
        // the settings are keyed by the table name, so two entries that give the same name could not be told apart
        if (new Set(names).size !== names.length) throw new Error('two files in the zip give the same table name: rename one of them');
        const initial: FileReview[] = zip.names.map((_entry, i) => ({ file, name: names[i], size: 0, detail: '', status: 'reading', bytesRead: 0 }));
        setReviews(initial);
        setSelectedReview(names[0]);
        for (let i = 0; i < zip.names.length; i += 1) {
          try {
            const f = await zip.open(zip.names[i]);
            if (controller.signal.aborted) return;
            update(names[i], { file: f, size: f.size, detail: formatFileSizeKb(f.size) });
            const preview = isJson
              ? await readJsonPreview(f, { signal: controller.signal, attachmentPaths: zip.attachmentPaths })
              : await buildImportPreviewStreaming(f, { signal: controller.signal, attachmentPaths: zip.attachmentPaths, onProgress: (bytesRead) => update(names[i], { bytesRead }) });
            update(names[i], { status: 'ready', bytesRead: f.size, preview, mappings: buildInitialMappings(preview) });
          } catch (e: any) {
            if (e?.name === 'AbortError') return;
            update(names[i], { status: 'error', error: e?.message || 'Failed to read the file' });
          }
        }
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
        setReviews([{ ...placeholder, status: 'error', error: e?.message || 'Failed to read the zip' }]);
      }
    })();
  };

  const changeMapping = (fileName: string, key: string, patch: Partial<ImportColumnMapping>) => {
    setReviews((prev) =>
      prev.map((r) => {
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
      })
    );
    setReviewError('');
  };

  const cleanupOf = (fileName: string): ImportCleanupOptionsState =>
    applyToAll ? sharedCleanup : cleanupByFile[fileName] ?? NO_CLEANUP;

  const changeCleanup = (fileName: string, next: ImportCleanupOptionsState) => {
    if (applyToAll) setSharedCleanup(next);
    else setCleanupByFile((prev) => ({ ...prev, [fileName]: next }));
  };

  // Turning "Apply to all tables" on gives every file the switches of the file being looked at; turning it off lets every
  // file keep the switches it has now, to be changed on its own
  const changeApplyToAll = (value: boolean) => {
    if (value) {
      setSharedCleanup(cleanupOf(selectedReview));
    } else {
      setCleanupByFile(Object.fromEntries(reviews.map((r) => [r.name, sharedCleanup])));
    }
    setApplyToAll(value);
  };

  // Import Base of the review: every file must be read, and keep at least one column; the columns chosen go to the server
  const importReviewed = () => {
    if (reviews.some((r) => r.status !== 'ready')) {
      setReviewError(file ? 'Wait until the file has been read, or go back and choose another one.' : 'Wait until every file has been read, or go back and remove the file that cannot be read.');
      return;
    }
    const config: ImportCsvConfig = { tables: {} };
    for (const r of reviews) {
      const titleProblem = findColumnTitleProblem(r.preview, r.mappings ?? {});
      if (titleProblem) {
        setSelectedReview(r.name);
        setReviewError(`${r.name}: ${titleProblem}`);
        return;
      }
      const columns = buildImportColumns(r.preview, r.mappings ?? {});
      if (columns.length === 0) {
        setSelectedReview(r.name);
        setReviewError(`Please include at least one column of ${r.name} before importing.`);
        return;
      }
      config.tables[r.name] = { columns, settings: buildCleanupSettings(cleanupOf(r.name)) };
    }
    void start(config);
  };

  const hasLoose = looseFiles.length > 0;
  // a loose .xlsx workbook is reviewed before it is imported, and so is a .zip (of csv or json files, or a workbook with its attachments)
  const looseXlsx = isXlsx && !!file && file.name.toLowerCase().endsWith('.xlsx');
  const zipReview = isFlat && !!file && file.name.toLowerCase().endsWith('.zip');
  const hasFile = !!file || hasLoose;
  // Files belong to rows: for a csv, xlsx or json import, attachments are off while the table data is off (and for loose CSV files, which carry none)
  // The name the new base gets when the name field is left empty: the file name without .csv, .xlsx, .json or .zip (the
  // server does the same); several loose files are named "Imported CSV" or "Imported JSON"
  const defaultBaseName = defaultBaseNameFor(isFlat, looseFiles.length > 1, looseLabel, file?.name || looseFiles[0]?.name || '');
  const attachmentsOff = hasLoose || (isFlat && !includeData);
  // The name of the new base follows the rules of the create base dialog: 3 to 50 characters. A name typed must also not be the
  // name of another base (case does not matter). With none typed, a csv, a workbook or a json file is named after the file: only
  // the length of that name is checked (the user is asked to type one when it cannot be used), and a name that is already used
  // is numbered ("name (2)") when the base is created, as the name stored in a Sereni Base file is, which is not checked.
  const typedName = title.trim();
  const nameCheck = checkBaseName(typedName, title, existingBases, isFlat, defaultBaseName);
  const nameError = nameCheck.isValid ? '' : nameCheck.error ?? 'Invalid base name';
  // true when it is the name of the file that cannot be used, because none is typed
  const nameErrorFromFile = !!nameError && !typedName;
  // what is wrong with the name of the file as a base name (none is typed): said in words about the file, and never offered as
  // the name to use. Empty when the file name can be used (or the format keeps the name stored in the file).
  const fileNameProblem = isFlat && defaultBaseName && !validateBaseName(defaultBaseName, []).isValid
    ? `The file name is ${fileNameLengthWord(defaultBaseName)} characters. Enter a name.`
    : '';
  // the name the base will get when none is typed: the name of the file, numbered when a base already has it
  const nameUsed = numberedName(defaultBaseName, existingBases);

  const chosenName = file?.name || (hasLoose ? looseFiles.map((f) => f.name).join(', ') : undefined);
  const looseTotalBytes = looseFiles.reduce((sum, f) => sum + f.size, 0);

  // Next (Sereni Base): the file is opened in the browser (only base.sbase.json of a zip is unpacked) for the review
  const startSbaseReview = async () => {
    if (!file || sbaseReading) return;
    if (sbase) { setReviewError(''); setStep('review'); return; }
    const run = ++sbaseRead.current;
    setSbaseReading(true);
    setFileError('');
    try {
      // the file was opened when it was chosen: it is read once
      const opened = sbaseOpened.current?.file === file ? sbaseOpened.current.opened : await openSbase(file);
      if (run !== sbaseRead.current) return;
      setSbase({ opened, selection: initialSelection(opened.doc) });
      setSelectedSbaseTable(opened.doc.schema.tables[0]?.key ?? '');
      setReviewError('');
      setStep('review');
    } catch (e: any) {
      if (run !== sbaseRead.current) return;
      setFileError(e?.message || 'The file could not be read');
    } finally {
      if (run === sbaseRead.current) setSbaseReading(false);
    }
  };

  const changeSbase = (change: (selection: SbaseSelection) => void) =>
    setSbase((current) => {
      if (!current) return current;
      const selection = structuredClone(current.selection);
      change(selection);
      return { ...current, selection };
    });

  const onJobStarted = (id: string, isAttached: boolean, controller: AbortController) => {
    jobIdRef.current = id;
    // minimized while the file was still going up: hand the job over now that it exists
    if (!isAttached) {
      trackJob({ id, type: 'import', title: chosenName });
      controller.abort();
    }
  };

  const showFailedJob = (finished: ImportJob, isAttached: boolean) => {
    const message = finished.error || 'Import failed';
    if (!isAttached) {
      toast.error(`Import failed: ${message}`);
      return;
    }
    setError(message);
    setProblems(finished.result?.problems || []);
    setServerLog(finished.result?.error_log || '');
    setPhase('failed');
  };

  const start = async (config?: ImportCsvConfig | SbaseImportConfig) => {
    if (!hasFile || !workspaceId || nameError) return;
    const controller = new AbortController();
    abortRef.current = controller;
    jobIdRef.current = null;
    const runId = ++runCounter.current;
    attachedRun.current = runId;
    const attached = () => attachedRun.current === runId;
    setPhase('running'); setPercent(0); setError(''); setProblems([]); setServerLog('');
    try {
      const finished = await importBaseFromSbase(
        workspaceId,
        hasLoose ? looseFiles : (file as File),
        { title, includeData, includeAttachments: includeAttachments && !attachmentsOff, includeAutomations: !isFlat && includeAutomations, includeSystemColumns: !isFlat && includeData && includeSystemColumns, format, ...(config ? { config } : {}) },
        (value) => { if (attached()) setPercent(value); },
        controller.signal,
        (started) => onJobStarted(started.id, attached(), controller),
      );
      if (finished.status === 'completed') {
        onImported(finished);
        if (!attached()) {
          toast.success(`“${finished.base_title || 'The base'}” was imported.`);
          return;
        }
        setJob(finished); setPercent(100); setPhase('done');
      } else {
        showFailedJob(finished, attached());
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      if (!attached()) {
        toast.error(`Import failed: ${e?.message || 'Import failed'}`);
        return;
      }
      setError(e?.message || 'Import failed');
      setProblems(e?.problems || []);
      setPhase('failed');
    }
  };

  // When the import is done, the same popup as for a CSV import shows what was created
  if (phase === 'done' && job) {
    const result = job.result;
    const summary: ImportSuccessSummary = {
      totalRows: result?.rows ?? 0,
      columns: result?.fields ?? 0,
      tableTitle: job.base_title,
      // the rows the database refused (csv, xlsx, json), the blank and repeated rows of the files, and the warnings: the
      // popup lists them as the one of a CSV table import does, and offers the error log as a text file
      errorRows: result?.skipped_rows ?? 0,
      emptyRows: result?.empty_rows ?? 0,
      duplicateRows: result?.duplicate_rows ?? 0,
      emptyRowsSkipped: 0,
      duplicatesRemoved: 0,
      warnings: result?.warnings?.length ?? 0,
      notImported: result?.not_imported ?? 0,
      timedOut: result?.timed_out ?? false,
      errorRowsFileContent: result?.error_log,
      stats: [
        { label: 'Tables', value: result?.tables ?? 0 },
        { label: 'Fields', value: result?.fields ?? 0 },
        { label: 'Views', value: result?.views ?? 0 },
        { label: 'Rows', value: result?.rows ?? 0 },
      ],
    };
    return <ImportSuccessModal open summary={summary} onClose={close} />;
  }

  // When the import failed, the same popup shows what went wrong, with the log to download and a way to try again
  if (phase === 'failed') {
    const errors = problems.length > 0 ? problems : [error];
    const summary: ImportSuccessSummary = {
      variant: 'failed',
      totalRows: 0,
      columns: 0,
      errorRows: 0,
      emptyRows: 0,
      duplicateRows: 0,
      emptyRowsSkipped: 0,
      duplicatesRemoved: 0,
      subtitle: failedSubtitle(problems.length > 0 && !!error, chosenName, error),
      errors,
      errorRowsFileContent: serverLog || buildFailedImportLog({ format, fileName: chosenName, message: error, problems }),
      stats: [
        { label: 'Tables', value: 0 },
        { label: 'Fields', value: 0 },
        { label: 'Views', value: 0 },
        { label: 'Rows', value: 0 },
      ],
    };
    return <ImportSuccessModal open summary={summary} onClose={close} onRetry={() => setPhase('pick')} />;
  }

  // The second step of the Sereni Base option: the review of the tables and fields of the file
  if (!isFlat && step === 'review' && sbase && phase === 'pick') {
    const { opened, selection } = sbase;
    const resolved = resolveSelection(opened.doc, selection);
    const summary = summarizeSbase(opened, selection, resolved, { includeData, includeAttachments, includeAutomations });
    const importChosen = () => void start(selectionToConfig(opened.doc, selection) ?? undefined);
    return (
      <div className="bg-modal-backdrop" onKeyDown={(e) => e.key === 'Escape' && close()}>
        <div
          key="review-step"
          className="bg-(--color-card) border border-(--color-border-primary) rounded-xl shadow-2xl w-[94vw] max-w-[1500px] h-[90vh] flex flex-col relative overflow-hidden"
          role="dialog"
          aria-label="Review and clean your data"
        >
          <div className="flex items-center justify-between p-4 border-b shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 bg-brand-100 text-brand-800 rounded-xl flex items-center justify-center shrink-0">
                <Upload className="text-green-600 h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xl font-semibold text-primary truncate">Review and clean your data</h2>
                <p className="text-sm text-secondary truncate">Check each table, choose which columns to import, and fix any columns. The import runs in the background.</p>
              </div>
            </div>
            <button onClick={close} className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center shrink-0" aria-label="Close">
              <X className="text-gray-400 h-5 w-5" />
            </button>
          </div>

          <ImportSbaseReview
            opened={opened}
            selection={selection}
            resolved={resolved}
            includeData={includeData}
            selectedTable={selectedSbaseTable}
            onSelectTable={setSelectedSbaseTable}
            onToggleField={(tableKey, fieldKey) => changeSbase((sel) => {
              // a field that is imported is left out (what needs it goes too); one that is not is ticked with what it needs (both ends of a link, the field a lookup reads)
              if (resolved.fieldShown[fieldKey]) sel.tables[tableKey].fields[fieldKey].include = false;
              else includeSbaseField(opened.doc, sel, fieldKey);
            })}
            onFieldTitle={(tableKey, fieldKey, value) => changeSbase((sel) => { sel.tables[tableKey].fields[fieldKey].title = value; })}
            onFieldType={(tableKey, fieldKey, uidt) => changeSbase((sel) => {
              const field = sel.tables[tableKey].fields[fieldKey];
              field.uidt = uidt;
              // a type with no column default drops the one that was typed; a new type starts with no default
              field.defaultValue = '';
            })}
            onFieldDefault={(tableKey, fieldKey, value) => changeSbase((sel) => { sel.tables[tableKey].fields[fieldKey].defaultValue = value; })}
            onCleanupChange={(tableKey, next) => changeSbase((sel) => {
              // while the switches are the same for every table, a change is made to all of them
              for (const key of applyToAll ? Object.keys(sel.tables) : [tableKey]) sel.tables[key].settings = next;
            })}
            applyToAll={applyToAll}
            onApplyToAllChange={(value) => {
              setApplyToAll(value);
              // turning it on makes every table follow the one that is shown
              if (value) changeSbase((sel) => { const shown = sel.tables[selectedSbaseTable]?.settings; if (shown) for (const key of Object.keys(sel.tables)) sel.tables[key].settings = shown; });
            }}
          />

          <SbaseReviewFooter
            opened={opened}
            selection={selection}
            resolved={resolved}
            includeData={includeData}
            problems={summary.problems}
            warnings={summary.warnings}
            importDisabled={summary.problems.length > 0 || !workspaceId || !!nameError}
            onCancel={close}
            onBack={() => setStep('pick')}
            onImport={importChosen}
          />
        </div>
      </div>
    );
  }

  // The second step of the Multiple CSV option: the review of each file (large layout, as the Single review)
  if ((isCsv || isXlsx || isJson) && step === 'review' && phase === 'pick') {
    const allReady = reviews.length > 0 && reviews.every((r) => r.status === 'ready');
    return (
      <div className="bg-modal-backdrop" onKeyDown={(e) => e.key === 'Escape' && close()}>
        {/* its own key: going between this step and the files step builds a new box, so the dialog does not slowly grow or shrink between the two sizes */}
        <div
          key="review-step"
          className="bg-(--color-card) border border-(--color-border-primary) rounded-xl shadow-2xl w-[94vw] max-w-[1500px] h-[90vh] flex flex-col relative overflow-hidden"
          role="dialog"
          aria-label="Review and clean your data"
        >
          <div className="flex items-center justify-between p-4 border-b shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 bg-brand-100 text-brand-800 rounded-xl flex items-center justify-center shrink-0">
                <Upload className="text-green-600 h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xl font-semibold text-primary truncate">Review and clean your data</h2>
                <p className="text-sm text-secondary truncate">{isXlsx ? 'Check each sheet, choose which columns to import, and fix any columns. The import runs in the background.' : 'Check each file, choose which columns to import, and fix any columns. The import runs in the background.'}</p>
              </div>
            </div>
            <button onClick={close} className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center shrink-0" aria-label="Close">
              <X className="text-gray-400 h-5 w-5" />
            </button>
          </div>

          <ImportCsvReview
            reviews={reviews}
            selectedName={selectedReview}
            unitLabel={isXlsx ? 'SHEETS' : 'FILES'}
            hideSingleTab={isJson}
            allowAttachment={zipReview}
            onSelect={setSelectedReview}
            onMappingChange={changeMapping}
            cleanupOf={cleanupOf}
            onCleanupChange={changeCleanup}
            applyToAll={applyToAll}
            onApplyToAllChange={changeApplyToAll}
          />

          <div className="flex items-center justify-between gap-3 p-4 border-t shrink-0">
            <p className="text-xs min-w-0 truncate" role={reviewError ? 'alert' : undefined}>
              {reviewError ? <span className="text-red-600">{reviewError}</span> : <span className="text-secondary">Import runs as a background job. You can minimize this dialog and follow it in Jobs.</span>}
            </p>
            <div className="flex items-center gap-3 shrink-0">
              <button type="button" onClick={close} className="px-8 py-2 rounded-xl border bg-card hover:bg-gray-50 text-gray-700">Cancel</button>
              <button type="button" onClick={() => { setReviewError(''); setStep('pick'); }} className="px-8 py-2 rounded-xl border bg-card hover:bg-gray-50 text-gray-700">Back</button>
              <button
                type="button"
                onClick={importReviewed}
                disabled={!allReady || !workspaceId || !!nameError}
                className="px-8 py-2 rounded-xl btn-primary font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Import Base
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // The CSV Single / Multiple dialog look (shared header, size, radio) is only for choosing a file; a running import looks as it always did
  const csvPick = (!!modeSwitcher || csvDialog) && phase === 'pick';
  // Sereni Base, Excel and JSON pick dialogs all share one fixed size (their content scrolls if it does not fit)
  const fixedPick = !csvPick && phase === 'pick';
  const dialogLabel = dialogLabelFor(format);
  const dialogSize = pickDialogSize(csvPick, fixedPick);
  const bodyClass = bodyClassFor(csvPick, fixedPick);
  const dropIcon = renderDropIcon(!!file, hasLoose);
  const emptyHint = emptyDropHint(looseKind, isXlsx);
  const helpIconColor = helpIconColorFor(nameError, typedName);
  const attachmentTip = attachmentTipFor({ hasLoose, looseLabel, isFlat, includeData });
  const nameMessage = renderNameMessage({ nameError, nameErrorFromFile, fileNameProblem, defaultBaseName, nameUsed, isFlat });
  const nextLabel = nextButtonLabel(sbaseReading, hasLoose || looseXlsx || zipReview || !isFlat);
  const looseDropContent = (
    <>
      <span className="text-sm text-gray-700 text-center"><span className="block">Drag &amp; Drop more {looseLabel} files here,</span><span className="block">or <span className="text-green-600 font-medium">click to add</span></span></span>
      <span className="text-xs text-gray-500 text-center">Several .{looseLabel.toLowerCase()} files, or one .zip of .{looseLabel.toLowerCase()} files</span>
      <span className="text-xs text-gray-500 text-center whitespace-nowrap">({IMPORT_MAX_LABEL} in all)</span>
    </>
  );
  const fileDropContent = (
    <>
      <span className="text-sm text-gray-700 font-medium">{file?.name}</span>
      <span className="text-xs text-gray-500">{file ? formatFileSizeKb(file.size) : null}</span>
    </>
  );
  const emptyDropContent = (
    <>
      {looseKind ? (
        <span className="text-sm text-gray-700 text-center">
          <span className="block">Drag &amp; Drop {looseLabel} files or a .zip here,</span>
          <span className="block">or <span className="text-green-600 font-medium">click to add</span></span>
        </span>
      ) : (
        <span className="text-sm text-gray-700 text-center text-balance">
          Drag &amp; Drop your zip file here, or <span className="text-green-600 font-medium whitespace-nowrap">click to add</span>
        </span>
      )}
      <span className="text-xs text-gray-500 text-center">{emptyHint}</span>
      <span className="text-xs text-gray-500 text-center whitespace-nowrap">({looseKind ? `${IMPORT_MAX_LABEL} in all` : IMPORT_MAX_LABEL})</span>
    </>
  );
  const singleDropContent = file ? fileDropContent : emptyDropContent;
  const dropContent = hasLoose ? looseDropContent : singleDropContent;
  const nextHandler = () => {
    if (hasLoose) startReview();
    else if (looseXlsx) startExcelReview();
    else if (zipReview) void startZipReview();
    else if (!isFlat) void startSbaseReview();
    else void start();
  };

  return (
    <div className="bg-modal-backdrop" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div key={csvPick ? 'files-step' : 'other-step'} className={`bg-modal max-w-lg! p-0! flex flex-col relative overflow-hidden ${dialogSize}`} role="dialog" aria-label={dialogLabel}>
        <div className="flex items-center justify-between p-4 border-b shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onBack && phase === 'pick' && (
              <button type="button" onClick={onBack} className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center shrink-0 cursor-pointer" aria-label="Back to import types" title="Back">
                <ArrowLeft className="text-gray-500 h-5 w-5" />
              </button>
            )}
            {csvPick && (
              <div className="w-10 h-10 bg-brand-100 text-brand-800 rounded-xl flex items-center justify-center shrink-0">
                <Upload className="text-green-600 h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-primary truncate">{csvPick ? CSV_IMPORT_TITLE : dialogLabel}</h2>
              <p className="text-sm text-secondary truncate">{csvPick ? CSV_IMPORT_SUBTITLE : dialogSubtitle(format)}</p>
            </div>
          </div>
          <button onClick={close} className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center shrink-0" aria-label={phase === 'running' ? 'Minimize' : 'Close'} title={phase === 'running' ? 'Minimize' : undefined}>
            {phase === 'running' ? <Minus className="text-gray-400 h-5 w-5" /> : <X className="text-gray-400 h-5 w-5" />}
          </button>
        </div>

        <div className={`${bodyClass} flex flex-col gap-y-4`}>
          {csvPick && modeSwitcher}
          {phase === 'pick' && (
            <>
              <input
                ref={inputRef}
                type="file"
                accept={acceptFor(format)}
                className="hidden"
                multiple={!!looseKind}
                onChange={(e) => (looseKind ? pickLoose(Array.from(e.target.files || [])) : pickFile(e.target.files?.[0] || null))}
              />
              <div
                role="button"
                tabIndex={0}
                onClick={() => inputRef.current?.click()}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  if (looseKind) {
                    void pickLoose(Array.from(e.dataTransfer.files || []));
                    return;
                  }
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void pickFile(dropped);
                }}
                className={`w-full border-2 border-dashed rounded-xl p-8 flex flex-col items-center gap-2 cursor-pointer transition-colors ${dragging ? 'bg-green-50 border-green-400' : 'hover:bg-gray-50'}`}
              >
                <span className="w-12 h-12 rounded-xl border bg-card shadow-sm flex items-center justify-center">
                  {dropIcon}
                </span>
                {dropContent}
              </div>

              {fileError && <p className="text-xs text-red-600 -mt-2" role="alert">{fileError}</p>}

              {hasLoose && (
                <div className="flex flex-col gap-y-1.5" aria-label={`Chosen ${looseLabel} files`}>
                  <ul className="flex flex-col gap-y-1 max-h-40 overflow-y-auto">
                    {looseFiles.map((f, i) => (
                      <li key={f.name} className="flex items-center gap-2 text-sm text-gray-700 border rounded-lg px-3 py-1.5">
                        <FileText className="w-4 h-4 text-green-600 shrink-0" />
                        <span className="truncate flex-1">{f.name}</span>
                        <span className="text-xs text-gray-500 shrink-0">{formatFileSizeKb(f.size)}</span>
                        <button type="button" onClick={() => removeLoose(i)} className="w-6 h-6 rounded hover:bg-gray-100 flex items-center justify-center shrink-0" aria-label={`Remove ${f.name}`}>
                          <X className="w-3.5 h-3.5 text-gray-500" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <span className="text-xs text-gray-500">{looseFiles.length} {looseFiles.length === 1 ? 'file' : 'files'}, {formatFileSizeKb(looseTotalBytes)} in total</span>
                </div>
              )}

              <div>
                <label className="text-sm font-medium text-gray-800 block mb-1.5" htmlFor="sbase-import-title">Name of Base</label>
                <div className="relative">
                  <input
                    id="sbase-import-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={50}
                    placeholder={isFlat ? 'Enter a name, or leave empty to use the file name' : 'Same as the name in the file'}
                    aria-invalid={!!nameError}
                    className={`w-full text-sm pl-3 pr-10 h-10 border rounded-lg text-primary bg-card outline-none ${nameError ? 'border-red-500 focus:border-red-500' : 'focus:border-primary'}`}
                  />
                  <div className="absolute right-3 top-1/2 h-5 w-4 transform -translate-y-1/2 z-50">
                    <span className="relative inline-block group">
                      <HelpCircle className={`w-4 h-4 cursor-help ${helpIconColor}`} aria-label="Base name requirements" />
                      <div className="invisible group-hover:visible absolute right-0 mt-1 mr-2 w-64 bg-card border rounded-xl shadow-lg p-3 text-sm z-50">
                        <h4 className="font-medium text-primary mb-2">Base name requirements:</h4>
                        <ul className="flex flex-col gap-y-1">
                          <li className={`flex items-center ${typedName.length >= 3 ? 'text-green-600' : 'text-gray-500'}`}>• Minimum 3 characters</li>
                        </ul>
                      </div>
                    </span>
                  </div>
                </div>
                {/* one line: the message or the hint on the left, the count on the right */}
                <div className="flex items-start justify-between gap-3 mt-1">
                  {nameMessage}
                  {/* a fixed width, so the text beside it does not wrap differently as the count goes from 9 to 10 */}
                  <span className="shrink-0 w-[5ch] text-right text-xs tabular-nums text-gray-500">{title.length}/50</span>
                </div>
              </div>

              <div className="flex flex-col gap-y-2.5">
                <h3 className="text-sm font-medium text-gray-800">Advanced Settings</h3>
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeData}
                    onChange={(e) => setIncludeData(e.target.checked)}
                  />
                  Import table data<InfoTip label="import table data" text="Off creates empty tables." />
                </label>
                <label className={`flex items-center gap-2 text-sm text-gray-700 select-none ${attachmentsOff ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
                  <input
                    type="checkbox"
                    checked={includeAttachments && !attachmentsOff}
                    disabled={attachmentsOff}
                    onChange={(e) => setIncludeAttachments(e.target.checked)}
                  />
                  Import attachment<InfoTip label="import attachment" text={attachmentTip} />
                </label>
                {!isFlat && (
                  <>
                <div>
                  <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
                    <input type="checkbox" checked={includeAutomations} onChange={(e) => setIncludeAutomations(e.target.checked)} />
                    Import triggers and functions<InfoTip label="import triggers and functions" text="Restores triggers and functions." />
                  </label>
                
                </div>
                <div>
                  <label className={`flex items-center gap-2 text-sm text-gray-700 select-none ${includeData ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}>
                    <input type="checkbox" checked={includeData && includeSystemColumns} disabled={!includeData} onChange={(e) => setIncludeSystemColumns(e.target.checked)} />
                    Import system columns<InfoTip label="import system columns" text="Keeps original id, dates and users. Needs table data." />
                  </label>
                </div>
                  </>
                )}
              </div>
            </>
          )}

          {phase === 'running' && (
            <div>
              <div className="flex items-center justify-between text-sm mb-2 gap-4">
                <span className="text-gray-700">{stageLabel(percent)}</span>
                <span className="text-gray-700 shrink-0">{percent}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-green-500 transition-all duration-500" style={{ width: `${percent}%` }} />
              </div>
            </div>
          )}
        </div>

        {phase === 'running' ? (
          <div className="flex items-center gap-2 px-4 py-3 border-t shrink-0 bg-gray-50 text-xs text-secondary">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>The import is running in the background.</span>
          </div>
        ) : (
        <div className="flex items-center justify-end gap-3 p-4 border-t shrink-0">
          <button type="button" onClick={close} className="px-10 py-2 rounded-xl border bg-card hover:bg-gray-50 text-gray-700">
            Cancel
          </button>
          {phase === 'pick' && (
            <button
              type="button"
              onClick={nextHandler}
              disabled={!hasFile || !workspaceId || !!nameError || sbaseReading}
              className="px-10 py-2 rounded-xl btn-primary font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {nextLabel}
            </button>
          )}
        </div>
        )}
      </div>
    </div>
  );
};
