// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type React from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { useToast } from '../../common/Toast';
import type { ExportFormat, ImportJob } from '../../../service/baseExportService';
import type { ExistingItem } from '../../../utils/nameValidation';
import type { FileReview } from './ImportCsvReview';
import type { ImportCleanupOptionsState } from './ImportCleanupOptions';
import type { LooseKind } from './looseFileCheck';
import type { OpenedSbase } from './sbaseFile';
import type { SbaseSelection } from './sbaseSelection';
import type { ZipListEntry } from './zipListing';


export const NO_CLEANUP: ImportCleanupOptionsState = { removeDuplicateRecords: false, trimExtraSpaces: false, removeEmptyRows: false };

export type Phase = 'pick' | 'running' | 'done' | 'failed';
export type Setter<T> = Dispatch<SetStateAction<T>>;
export type SbaseState = { opened: OpenedSbase; selection: SbaseSelection } | null;

/** Everything the import modal keeps (state, setters, refs) and its props: what the extracted handlers and views work on */
export interface ImportBase {
  workspaceId: string;
  existingBases: ExistingItem[];
  format: ExportFormat;
  onClose: () => void;
  onImported: (job: ImportJob) => void;
  onBack?: () => void;
  modeSwitcher?: React.ReactNode;
  csvDialog: boolean;
  isCsv: boolean;
  isXlsx: boolean;
  isJson: boolean;
  isFlat: boolean;
  looseKind: LooseKind | null;
  looseLabel: string;
  toast: ReturnType<typeof useToast>;

  file: File | null;
  looseFiles: File[];
  /** The table files inside the picked .zip of a csv or json import, as listed under it; empty when there is no zip */
  zipEntries: ZipListEntry[];
  step: 'pick' | 'review';
  reviews: FileReview[];
  selectedReview: string;
  reviewError: string;
  sbase: SbaseState;
  sbaseReading: boolean;
  selectedSbaseTable: string;
  applyToAll: boolean;
  sharedCleanup: ImportCleanupOptionsState;
  cleanupByFile: Record<string, ImportCleanupOptionsState>;
  title: string;
  includeData: boolean;
  includeAttachments: boolean;
  includeAutomations: boolean;
  includeSystemColumns: boolean;
  dragging: boolean;
  fileError: string;
  phase: Phase;
  percent: number;
  job: ImportJob | null;
  error: string;
  problems: string[];
  serverLog: string;

  setFile: Setter<File | null>;
  setLooseFiles: Setter<File[]>;
  setZipEntries: Setter<ZipListEntry[]>;
  setStep: Setter<'pick' | 'review'>;
  setReviews: Setter<FileReview[]>;
  setSelectedReview: Setter<string>;
  setReviewError: Setter<string>;
  setSbase: Setter<SbaseState>;
  setSbaseReading: Setter<boolean>;
  setSelectedSbaseTable: Setter<string>;
  setApplyToAll: Setter<boolean>;
  setSharedCleanup: Setter<ImportCleanupOptionsState>;
  setCleanupByFile: Setter<Record<string, ImportCleanupOptionsState>>;
  setTitle: Setter<string>;
  setIncludeData: Setter<boolean>;
  setIncludeAttachments: Setter<boolean>;
  setIncludeAutomations: Setter<boolean>;
  setIncludeSystemColumns: Setter<boolean>;
  setDragging: Setter<boolean>;
  setFileError: Setter<string>;
  setPhase: Setter<Phase>;
  setPercent: Setter<number>;
  setJob: Setter<ImportJob | null>;
  setError: Setter<string>;
  setProblems: Setter<string[]>;
  setServerLog: Setter<string>;

  sbaseRead: RefObject<number>;
  sbaseOpened: RefObject<{ file: File; opened: OpenedSbase } | null>;
  readAbortRef: RefObject<AbortController | null>;
  inputRef: RefObject<HTMLInputElement | null>;
  abortRef: RefObject<AbortController | null>;
  jobIdRef: RefObject<string | null>;
  runCounter: RefObject<number>;
  attachedRun: RefObject<number | null>;
}

/** What is worked out from the base each render */
export interface ImportView {
  hasLoose: boolean;
  looseXlsx: boolean;
  zipReview: boolean;
  hasFile: boolean;
  defaultBaseName: string;
  attachmentsOff: boolean;
  typedName: string;
  nameError: string;
  nameErrorFromFile: boolean;
  fileNameProblem: string;
  nameUsed: string;
  chosenName: string | undefined;
  looseTotalBytes: number;
}

export type ImportCtx = ImportBase & ImportView;
