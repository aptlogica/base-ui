// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useRef, useState } from 'react';
import { useToast } from '../common/Toast';
import type { ExportFormat, ImportJob } from '../../service/baseExportService';
import type { ExistingItem } from '../../utils/nameValidation';
import type { FileReview } from './importer/ImportCsvReview';
import type { ImportCleanupOptionsState } from './importer/ImportCleanupOptions';
import type { OpenedSbase } from './importer/sbaseFile';
import type { SbaseSelection } from './importer/sbaseSelection';
import { NO_CLEANUP, type ImportBase, type ImportCtx, type Phase, type SbaseState, type Setter } from './importer/importSbaseCtx';
import { deriveImportView, looseKindFor } from './importer/importSbaseDerived';
import { makeHandlers } from './importer/importSbaseActions';
import type { ZipListEntry } from './importer/zipListing';
import { renderImportStage } from './importer/ImportSbaseStages';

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


type ResetTargets = {
  sbaseRead: { current: number };
  readAbortRef: { current: AbortController | null };
  setSbase: Setter<SbaseState>;
  setSbaseReading: Setter<boolean>;
  setStep: Setter<'pick' | 'review'>;
  setReviews: Setter<FileReview[]>;
  setSelectedReview: Setter<string>;
};

// Choosing another workbook or zip (or none) throws away what was read of the one before
const discardReadOfPreviousFile = (isFlat: boolean, t: ResetTargets): void => {
  if (!isFlat) {
    // Sereni Base: another file (or none) starts the review again
    t.sbaseRead.current += 1;
    t.setSbase(null);
    t.setSbaseReading(false);
    t.setStep('pick');
    return;
  }
  t.readAbortRef.current?.abort();
  t.setReviews([]);
  t.setSelectedReview('');
  t.setStep('pick');
};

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
  // the table files inside a picked .zip, listed under it so they can be left out one by one
  const [zipEntries, setZipEntries] = useState<ZipListEntry[]>([]);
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

  useEffect(() => {
    discardReadOfPreviousFile(isFlat, { sbaseRead, readAbortRef, setSbase, setSbaseReading, setStep, setReviews, setSelectedReview });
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

  const base: ImportBase = {
    workspaceId, existingBases, format, onClose, onImported, onBack, modeSwitcher, csvDialog,
    isCsv, isXlsx, isJson, isFlat, looseKind, looseLabel, toast,
    file, looseFiles, zipEntries, step, reviews, selectedReview, reviewError, sbase, sbaseReading, selectedSbaseTable,
    applyToAll, sharedCleanup, cleanupByFile, title, includeData, includeAttachments, includeAutomations,
    includeSystemColumns, dragging, fileError, phase, percent, job, error, problems, serverLog,
    setFile, setLooseFiles, setZipEntries, setStep, setReviews, setSelectedReview, setReviewError, setSbase, setSbaseReading,
    setSelectedSbaseTable, setApplyToAll, setSharedCleanup, setCleanupByFile, setTitle, setIncludeData,
    setIncludeAttachments, setIncludeAutomations, setIncludeSystemColumns, setDragging, setFileError, setPhase,
    setPercent, setJob, setError, setProblems, setServerLog,
    sbaseRead, sbaseOpened, readAbortRef, inputRef, abortRef, jobIdRef, runCounter, attachedRun,
  };
  const ctx: ImportCtx = { ...base, ...deriveImportView(base) };
  return renderImportStage(ctx, makeHandlers(ctx));
};
