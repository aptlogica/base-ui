// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { ArrowLeft, X, Minus, Upload, FileArchive, FileText, Loader2, HelpCircle } from 'lucide-react';
import type { ExportFormat, ImportJob } from '../../../service/baseExportService';
import { InfoTip } from '../InfoTip';
import { ImportSuccessModal, type ImportSuccessSummary } from './ImportSuccessModal';
import { CSV_DIALOG_SIZE, CSV_IMPORT_SUBTITLE, CSV_IMPORT_TITLE } from './CsvModeRadio';
import type { LooseKind } from './looseFileCheck';
import { ImportCsvReview } from './ImportCsvReview';
import { formatFileSizeKb, IMPORT_MAX_LABEL } from './importFileSize';
import { includeSbaseField, resolveSelection, selectionToConfig, type SbaseSelection } from './sbaseSelection';
import { summarizeSbase } from './sbasePreview';
import { SbaseReviewFooter } from './SbaseReviewFooter';
import { ImportSbaseReview } from './ImportSbaseReview';
import { buildFailedImportLog } from './importErrorLog';
import type { ImportCtx } from './importSbaseCtx';
import type { ImportHandlers } from './importSbaseActions';
import type { OpenedSbase } from './sbaseFile';
import type { ImportCleanupOptionsState } from './ImportCleanupOptions';

const PICK_DIALOG_SIZE = CSV_DIALOG_SIZE;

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

// What the server is doing at this percent (the import job reports 0..100)
const stageLabel = (percent: number): string => {
  if (percent < 5) return 'Reading the file…';
  if (percent < 40) return 'Creating tables and fields…';
  if (percent < 90) return 'Importing rows…';
  return 'Finishing up…';
};

// One size for every import dialog (Sereni Base, Excel, JSON and CSV) while a file is chosen
const DropZone: React.FC<{ dragging: boolean; onActivate: () => void; onDragging: (value: boolean) => void; onDropFiles: (files: File[]) => void; children: React.ReactNode }> = ({ dragging, onActivate, onDragging, onDropFiles, children }) => (
  <button
    type="button"
    onClick={onActivate}
    onDragOver={(e) => { e.preventDefault(); onDragging(true); }}
    onDragLeave={() => onDragging(false)}
    onDrop={(e) => {
      e.preventDefault();
      onDragging(false);
      onDropFiles(Array.from(e.dataTransfer.files || []));
    }}
    className={`w-full min-w-0 overflow-hidden border-2 border-dashed rounded-xl p-8 flex flex-col items-center gap-2 cursor-pointer transition-colors ${dragging ? 'bg-green-50 border-green-400' : 'hover:bg-gray-50'}`}
  >
    {children}
  </button>
);

type StageProps = { ctx: ImportCtx; h: ImportHandlers };

const escapeCloses = (h: ImportHandlers) => (e: React.KeyboardEvent) => e.key === 'Escape' && h.close();

// ---- done / failed ----

const doneStats = (result: ImportJob['result']) => [
  { label: 'Tables', value: result?.tables ?? 0 },
  { label: 'Fields', value: result?.fields ?? 0 },
  { label: 'Views', value: result?.views ?? 0 },
  { label: 'Rows', value: result?.rows ?? 0 },
];

const doneSummary = (job: ImportJob): ImportSuccessSummary => {
  const result = job.result;
  return {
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
    stats: doneStats(result),
  };
};

const failedSummary = (ctx: ImportCtx): ImportSuccessSummary => {
  const { problems, error, chosenName, serverLog, format } = ctx;
  const errors = problems.length > 0 ? problems : [error];
  return {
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
};

// ---- the reviews ----

const ReviewHeader: React.FC<{ subtitle: string; onClose: () => void }> = ({ subtitle, onClose }) => (
  <div className="flex items-center justify-between p-4 border-b shrink-0">
    <div className="flex items-center gap-3 min-w-0">
      <div className="w-10 h-10 bg-brand-100 text-brand-800 rounded-xl flex items-center justify-center shrink-0">
        <Upload className="text-green-600 h-5 w-5" />
      </div>
      <div className="min-w-0">
        <h2 className="text-xl font-semibold text-primary truncate">Review and clean your data</h2>
        <p className="text-sm text-secondary truncate">{subtitle}</p>
      </div>
    </div>
    <button onClick={onClose} className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center shrink-0" aria-label="Close">
      <X className="text-gray-400 h-5 w-5" />
    </button>
  </div>
);

const REVIEW_DIALOG_CLASS = 'bg-(--color-card) border border-(--color-border-primary) rounded-xl shadow-2xl w-[94vw] max-w-[1500px] h-[90vh] flex flex-col relative overflow-hidden text-inherit max-h-none';

// a field that is imported is left out (what needs it goes too); one that is not is ticked with what it needs (both ends of a link, the field a lookup reads)
const toggleSbaseField = (opened: OpenedSbase, resolved: ReturnType<typeof resolveSelection>, sel: SbaseSelection, tableKey: string, fieldKey: string): void => {
  if (resolved.fieldShown[fieldKey]) sel.tables[tableKey].fields[fieldKey].include = false;
  else includeSbaseField(opened.doc, sel, fieldKey);
};

const setSbaseFieldType = (sel: SbaseSelection, tableKey: string, fieldKey: string, uidt: any): void => {
  const field = sel.tables[tableKey].fields[fieldKey];
  field.uidt = uidt;
  // a type with no column default drops the one that was typed; a new type starts with no default
  field.defaultValue = '';
};

// while the switches are the same for every table, a change is made to all of them
const setAllTablesCleanup = (sel: SbaseSelection, next: ImportCleanupOptionsState): void => {
  for (const key of Object.keys(sel.tables)) sel.tables[key].settings = next;
};
const setTableCleanup = (sel: SbaseSelection, tableKey: string, next: ImportCleanupOptionsState): void => {
  sel.tables[tableKey].settings = next;
};

// turning it on makes every table follow the one that is shown
const followShownTable = (sel: SbaseSelection, selectedTable: string): void => {
  const shown = sel.tables[selectedTable]?.settings;
  if (shown) for (const key of Object.keys(sel.tables)) sel.tables[key].settings = shown;
};

const SbaseReviewStage: React.FC<StageProps & { opened: OpenedSbase; selection: SbaseSelection }> = ({ ctx, h, opened, selection }) => {
  const { includeData, includeAttachments, includeAutomations, workspaceId, nameError, applyToAll, selectedSbaseTable } = ctx;
  const resolved = resolveSelection(opened.doc, selection);
  const summary = summarizeSbase(opened, selection, resolved, { includeData, includeAttachments, includeAutomations });
  const importChosen = () => void h.start(selectionToConfig(opened.doc, selection) ?? undefined);
  return (
      <dialog
        open
        key="review-step"
        className={REVIEW_DIALOG_CLASS}
        aria-label="Review and clean your data"
        onKeyDown={escapeCloses(h)}
      >
        <ReviewHeader subtitle="Check each table, choose which columns to import, and fix any columns. The import runs in the background." onClose={h.close} />

        <ImportSbaseReview
          opened={opened}
          selection={selection}
          resolved={resolved}
          includeData={includeData}
          selectedTable={selectedSbaseTable}
          onSelectTable={ctx.setSelectedSbaseTable}
          onToggleField={(tableKey, fieldKey) => h.changeSbase((sel) => toggleSbaseField(opened, resolved, sel, tableKey, fieldKey))}
          onFieldTitle={(tableKey, fieldKey, value) => h.changeSbase((sel) => { sel.tables[tableKey].fields[fieldKey].title = value; })}
          onFieldType={(tableKey, fieldKey, uidt) => h.changeSbase((sel) => setSbaseFieldType(sel, tableKey, fieldKey, uidt))}
          onFieldDefault={(tableKey, fieldKey, value) => h.changeSbase((sel) => { sel.tables[tableKey].fields[fieldKey].defaultValue = value; })}
          onCleanupChange={(tableKey, next) => h.changeSbase((sel) => (applyToAll ? setAllTablesCleanup(sel, next) : setTableCleanup(sel, tableKey, next)))}
          applyToAll={applyToAll}
          onApplyToAllChange={(value) => {
            ctx.setApplyToAll(value);
            if (value) h.changeSbase((sel) => followShownTable(sel, selectedSbaseTable));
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
          onCancel={h.close}
          onBack={() => ctx.setStep('pick')}
          onImport={importChosen}
        />
      </dialog>
  );
};

const FlatReviewNote: React.FC<{ reviewError: string }> = ({ reviewError }) => (
  <p className="text-xs min-w-0 truncate" role={reviewError ? 'alert' : undefined}>
    {reviewError ? <span className="text-red-600">{reviewError}</span> : <span className="text-secondary">Import runs as a background job. You can minimize this dialog and follow it in Jobs.</span>}
  </p>
);

const FlatReviewStage: React.FC<StageProps> = ({ ctx, h }) => {
  const { reviews, isXlsx, isJson, zipReview, reviewError, workspaceId, nameError } = ctx;
  const allReady = reviews.length > 0 && reviews.every((r) => r.status === 'ready');
  // its own key: going between this step and the files step builds a new box, so the dialog does not slowly grow or shrink between the two sizes
  return (
      <dialog
        open
        key="review-step"
        className={REVIEW_DIALOG_CLASS}
        aria-label="Review and clean your data"
        onKeyDown={escapeCloses(h)}
      >
        <ReviewHeader
          subtitle={isXlsx ? 'Check each sheet, choose which columns to import, and fix any columns. The import runs in the background.' : 'Check each file, choose which columns to import, and fix any columns. The import runs in the background.'}
          onClose={h.close}
        />

        <ImportCsvReview
          reviews={reviews}
          selectedName={ctx.selectedReview}
          unitLabel={isXlsx ? 'SHEETS' : 'FILES'}
          hideSingleTab={isJson}
          allowAttachment={zipReview}
          onSelect={ctx.setSelectedReview}
          onMappingChange={h.changeMapping}
          cleanupOf={h.cleanupOf}
          onCleanupChange={h.changeCleanup}
          applyToAll={ctx.applyToAll}
          onApplyToAllChange={h.changeApplyToAll}
        />

        <div className="flex items-center justify-between gap-3 p-4 border-t shrink-0">
          <FlatReviewNote reviewError={reviewError} />
          <div className="flex items-center gap-3 shrink-0">
            <button type="button" onClick={h.close} className="px-8 py-2 rounded-xl border bg-card hover:bg-gray-50 text-gray-700">Cancel</button>
            <button type="button" onClick={() => { ctx.setReviewError(''); ctx.setStep('pick'); }} className="px-8 py-2 rounded-xl border bg-card hover:bg-gray-50 text-gray-700">Back</button>
            <button
              type="button"
              onClick={h.importReviewed}
              disabled={!allReady || !workspaceId || !!nameError}
              className="px-8 py-2 rounded-xl btn-primary font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Import Base
            </button>
          </div>
        </div>
      </dialog>
  );
};

// ---- the file step ----

const LooseDropContent: React.FC<{ looseLabel: string }> = ({ looseLabel }) => (
  <>
    <span className="text-sm text-gray-700 text-center"><span className="block">Drag &amp; Drop more {looseLabel} files here,</span><span className="block">or <span className="text-green-600 font-medium">click to add</span></span></span>
    <span className="text-xs text-gray-500 text-center">Several .{looseLabel.toLowerCase()} files, or one .zip of .{looseLabel.toLowerCase()} files</span>
    <span className="text-xs text-gray-500 text-center whitespace-nowrap">({IMPORT_MAX_LABEL} in all)</span>
  </>
);

const FileDropContent: React.FC<{ file: File | null }> = ({ file }) => (
  <>
    <span className="block w-full min-w-0 text-sm text-gray-700 font-medium truncate text-center px-4" title={file?.name}>{file?.name}</span>
    <span className="text-xs text-gray-500">{file ? formatFileSizeKb(file.size) : null}</span>
  </>
);

const EmptyDropPrompt: React.FC<{ looseKind: LooseKind | null; looseLabel: string }> = ({ looseKind, looseLabel }) => {
  if (looseKind) {
    return (
      <span className="text-sm text-gray-700 text-center">
        <span className="block">Drag &amp; Drop {looseLabel} files or a .zip here,</span>
        <span className="block">or <span className="text-green-600 font-medium">click to add</span></span>
      </span>
    );
  }
  return (
    <span className="text-sm text-gray-700 text-center text-balance">
      Drag &amp; Drop your zip file here, or <span className="text-green-600 font-medium whitespace-nowrap">click to add</span>
    </span>
  );
};

const EmptyDropContent: React.FC<{ looseKind: LooseKind | null; looseLabel: string; isXlsx: boolean }> = ({ looseKind, looseLabel, isXlsx }) => (
  <>
    <EmptyDropPrompt looseKind={looseKind} looseLabel={looseLabel} />
    <span className="text-xs text-gray-500 text-center">{emptyDropHint(looseKind, isXlsx)}</span>
    <span className="text-xs text-gray-500 text-center whitespace-nowrap">({looseKind ? `${IMPORT_MAX_LABEL} in all` : IMPORT_MAX_LABEL})</span>
  </>
);

const DropContent: React.FC<{ ctx: ImportCtx }> = ({ ctx }) => {
  if (ctx.hasLoose) return <LooseDropContent looseLabel={ctx.looseLabel} />;
  if (ctx.file) return <FileDropContent file={ctx.file} />;
  return <EmptyDropContent looseKind={ctx.looseKind} looseLabel={ctx.looseLabel} isXlsx={ctx.isXlsx} />;
};

const LooseFileList: React.FC<StageProps> = ({ ctx, h }) => {
  const { looseFiles, looseLabel } = ctx;
  return (
    <div className="flex flex-col gap-y-1.5" aria-label={`Chosen ${looseLabel} files`}>
      <ul className="flex flex-col gap-y-1 max-h-40 overflow-y-auto">
        {looseFiles.map((f, i) => (
          <li key={f.name} className="flex items-center gap-2 text-sm text-gray-700 border rounded-lg px-3 py-1.5">
            <FileText className="w-4 h-4 text-green-600 shrink-0" />
            <span className="truncate flex-1">{f.name}</span>
            <span className="text-xs text-gray-500 shrink-0">{formatFileSizeKb(f.size)}</span>
            <button type="button" onClick={() => h.removeLoose(i)} className="w-6 h-6 rounded hover:bg-gray-100 flex items-center justify-center shrink-0" aria-label={`Remove ${f.name}`}>
              <X className="w-3.5 h-3.5 text-gray-500" />
            </button>
          </li>
        ))}
      </ul>
      <span className="text-xs text-gray-500">{looseFiles.length} {looseFiles.length === 1 ? 'file' : 'files'}, {formatFileSizeKb(ctx.looseTotalBytes)} in total</span>
    </div>
  );
};

// The table files inside a picked .zip, each with its size and a button to leave it out of the import
const ZipFileList: React.FC<StageProps> = ({ ctx, h }) => {
  const { zipEntries, looseLabel } = ctx;
  const total = zipEntries.reduce((sum, e) => sum + e.size, 0);
  return (
    <div className="flex flex-col gap-y-1.5" aria-label={`${looseLabel} files in the zip`}>
      <ul className="flex flex-col gap-y-1 max-h-40 overflow-y-auto">
        {zipEntries.map((e) => (
          <li key={e.name} className="flex items-center gap-2 text-sm text-gray-700 border rounded-lg px-3 py-1.5">
            <FileText className="w-4 h-4 text-green-600 shrink-0" />
            <span className="truncate flex-1" title={e.name}>{e.name}</span>
            <span className="text-xs text-gray-500 shrink-0">{formatFileSizeKb(e.size)}</span>
            <button type="button" onClick={() => void h.removeZipEntry(e.name)} className="w-6 h-6 rounded hover:bg-gray-100 flex items-center justify-center shrink-0" aria-label={`Remove ${e.name}`}>
              <X className="w-3.5 h-3.5 text-gray-500" />
            </button>
          </li>
        ))}
      </ul>
      <span className="text-xs text-gray-500">{zipEntries.length} {zipEntries.length === 1 ? 'file' : 'files'} in the zip, {formatFileSizeKb(total)} in total</span>
    </div>
  );
};

const NameField: React.FC<{ ctx: ImportCtx }> = ({ ctx }) => {
  const { title, isFlat, nameError, typedName } = ctx;
  const helpIconColor = helpIconColorFor(nameError, typedName);
  const nameMessage = renderNameMessage(ctx);
  return (
    <div>
      <label className="text-sm font-medium text-gray-800 block mb-1.5" htmlFor="sbase-import-title">Name of Base</label>
      <div className="relative">
        <input
          id="sbase-import-title"
          type="text"
          value={title}
          onChange={(e) => ctx.setTitle(e.target.value)}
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
  );
};

const SbaseOnlySettings: React.FC<{ ctx: ImportCtx }> = ({ ctx }) => {
  const { includeData, includeAutomations, includeSystemColumns } = ctx;
  return (
    <>
      <div>
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
          <input type="checkbox" checked={includeAutomations} onChange={(e) => ctx.setIncludeAutomations(e.target.checked)} />
          Import triggers and functions<InfoTip label="import triggers and functions" text="Restores triggers and functions." />
        </label>

      </div>
      <div>
        <label className={`flex items-center gap-2 text-sm text-gray-700 select-none ${includeData ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}>
          <input type="checkbox" checked={includeData && includeSystemColumns} disabled={!includeData} onChange={(e) => ctx.setIncludeSystemColumns(e.target.checked)} />
          Import system columns<InfoTip label="import system columns" text="Keeps original id, dates and users. Needs table data." />
        </label>
      </div>
    </>
  );
};

const AdvancedSettings: React.FC<{ ctx: ImportCtx }> = ({ ctx }) => {
  const { includeData, includeAttachments, attachmentsOff, isFlat } = ctx;
  const attachmentTip = attachmentTipFor(ctx);
  return (
    <div className="flex flex-col gap-y-2.5">
      <h3 className="text-sm font-medium text-gray-800">Advanced Settings</h3>
      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={includeData}
          onChange={(e) => ctx.setIncludeData(e.target.checked)}
        />
        Import table data<InfoTip label="import table data" text="Off creates empty tables." />
      </label>
      <label className={`flex items-center gap-2 text-sm text-gray-700 select-none ${attachmentsOff ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
        <input
          type="checkbox"
          checked={includeAttachments && !attachmentsOff}
          disabled={attachmentsOff}
          onChange={(e) => { ctx.setIncludeAttachments(e.target.checked); ctx.setFileError(''); }}
        />
        Import attachment<InfoTip label="import attachment" text={attachmentTip} />
      </label>
      {!isFlat && <SbaseOnlySettings ctx={ctx} />}
    </div>
  );
};

const chosenFiles = (e: React.ChangeEvent<HTMLInputElement>): File[] => Array.from(e.target.files || []);

const onFileInput = (ctx: ImportCtx, h: ImportHandlers, e: React.ChangeEvent<HTMLInputElement>) =>
  (ctx.looseKind ? h.pickLoose(chosenFiles(e)) : h.pickFile(e.target.files?.[0] || null));

const onDropFiles = (ctx: ImportCtx, h: ImportHandlers, dropped: File[]): void => {
  if (ctx.looseKind) {
    void h.pickLoose(dropped);
    return;
  }
  if (dropped[0]) void h.pickFile(dropped[0]);
};

const PickForm: React.FC<StageProps> = ({ ctx, h }) => {
  const { looseKind, format, fileError, hasLoose } = ctx;
  const dropIcon = renderDropIcon(!!ctx.file, hasLoose);
  return (
    <>
      <input
        ref={ctx.inputRef}
        type="file"
        accept={acceptFor(format)}
        className="hidden"
        multiple={!!looseKind}
        onChange={(e) => onFileInput(ctx, h, e)}
      />
      <DropZone
        dragging={ctx.dragging}
        onActivate={() => ctx.inputRef.current?.click()}
        onDragging={ctx.setDragging}
        onDropFiles={(dropped) => onDropFiles(ctx, h, dropped)}
      >
        <span className="w-12 h-12 rounded-xl border bg-card shadow-sm flex items-center justify-center">
          {dropIcon}
        </span>
        <DropContent ctx={ctx} />
      </DropZone>

      {fileError && <p className="text-xs text-red-600 -mt-2" role="alert">{fileError}</p>}

      {hasLoose && <LooseFileList ctx={ctx} h={h} />}
      {ctx.zipEntries.length > 0 && <ZipFileList ctx={ctx} h={h} />}

      <NameField ctx={ctx} />

      <AdvancedSettings ctx={ctx} />
    </>
  );
};

const RunningBar: React.FC<{ percent: number }> = ({ percent }) => (
  <div>
    <div className="flex items-center justify-between text-sm mb-2 gap-4">
      <span className="text-gray-700">{stageLabel(percent)}</span>
      <span className="text-gray-700 shrink-0">{percent}%</span>
    </div>
    <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
      <progress className="sr-only" value={percent} max={100} />
      <div className="h-full rounded-full bg-green-500 transition-all duration-500" style={{ width: `${percent}%` }} />
    </div>
  </div>
);

type PickLook = { csvPick: boolean; dialogLabel: string };

const PickHeader: React.FC<StageProps & { look: PickLook }> = ({ ctx, h, look }) => {
  const { phase, onBack, format } = ctx;
  const { csvPick, dialogLabel } = look;
  return (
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
      <button onClick={h.close} className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center shrink-0" aria-label={phase === 'running' ? 'Minimize' : 'Close'} title={phase === 'running' ? 'Minimize' : undefined}>
        {phase === 'running' ? <Minus className="text-gray-400 h-5 w-5" /> : <X className="text-gray-400 h-5 w-5" />}
      </button>
    </div>
  );
};

const PickFooter: React.FC<StageProps> = ({ ctx, h }) => {
  const { phase, sbaseReading } = ctx;
  if (phase === 'running') {
    return (
      <div className="flex items-center gap-2 px-4 py-3 border-t shrink-0 bg-gray-50 text-xs text-secondary">
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        <span>The import is running in the background.</span>
      </div>
    );
  }
  const nextLabel = nextButtonLabel(sbaseReading, ctx.hasLoose || ctx.looseXlsx || ctx.zipReview || !ctx.isFlat);
  return (
    <div className="flex items-center justify-end gap-3 p-4 border-t shrink-0">
      <button type="button" onClick={h.close} className="px-10 py-2 rounded-xl border bg-card hover:bg-gray-50 text-gray-700">
        Cancel
      </button>
      {phase === 'pick' && (
        <button
          type="button"
          onClick={h.nextStep}
          disabled={!ctx.hasFile || !ctx.workspaceId || !!ctx.nameError || sbaseReading}
          className="px-10 py-2 rounded-xl btn-primary font-medium disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {nextLabel}
        </button>
      )}
    </div>
  );
};

const PickStage: React.FC<StageProps> = ({ ctx, h }) => {
  const { phase, modeSwitcher, csvDialog, format } = ctx;
  // The CSV Single / Multiple dialog look (shared header, size, radio) is only for choosing a file; a running import looks as it always did
  const csvPick = (!!modeSwitcher || csvDialog) && phase === 'pick';
  // Sereni Base, Excel and JSON pick dialogs all share one fixed size (their content scrolls if it does not fit)
  const fixedPick = !csvPick && phase === 'pick';
  const dialogLabel = dialogLabelFor(format);
  const dialogSize = pickDialogSize(csvPick, fixedPick);
  const bodyClass = bodyClassFor(csvPick, fixedPick);
  return (
      <dialog open key={csvPick ? 'files-step' : 'other-step'} className={`bg-modal max-w-lg! p-0! flex flex-col relative overflow-hidden text-inherit ${dialogSize}`} aria-label={dialogLabel} onKeyDown={escapeCloses(h)}>
        <PickHeader ctx={ctx} h={h} look={{ csvPick, dialogLabel }} />

        <div className={`${bodyClass} flex flex-col gap-y-4`}>
          {csvPick && modeSwitcher}
          {phase === 'pick' && <PickForm ctx={ctx} h={h} />}

          {phase === 'running' && <RunningBar percent={ctx.percent} />}
        </div>

        <PickFooter ctx={ctx} h={h} />
      </dialog>
  );
};

/** The step the modal is at: the finished or failed popup, one of the two reviews, or the choice of the file */
export const renderImportStage = (ctx: ImportCtx, h: ImportHandlers): React.ReactElement => {
  const { phase, job, sbase } = ctx;
  // When the import is done, the same popup as for a CSV import shows what was created
  if (phase === 'done' && job) return <ImportSuccessModal open summary={doneSummary(job)} onClose={h.close} />;
  // When the import failed, the same popup shows what went wrong, with the log to download and a way to try again
  if (phase === 'failed') return <ImportSuccessModal open summary={failedSummary(ctx)} onClose={h.close} onRetry={() => ctx.setPhase('pick')} />;
  const reviewing = ctx.step === 'review' && phase === 'pick';
  // The second step of the Sereni Base option: the review of the tables and fields of the file
  let stage = <PickStage ctx={ctx} h={h} />;
  if (!ctx.isFlat && reviewing && sbase) stage = <SbaseReviewStage ctx={ctx} h={h} opened={sbase.opened} selection={sbase.selection} />;
  // The second step of the Multiple CSV option: the review of each file (large layout, as the Single review)
  else if (ctx.isFlat && reviewing) stage = <FlatReviewStage ctx={ctx} h={h} />;
  // one backdrop for every step: it stays mounted between them
  return <div className="bg-modal-backdrop">{stage}</div>;
};
