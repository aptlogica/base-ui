// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { AlertTriangle, Check, Loader2 } from 'lucide-react';
import type { ImportColumnMapping, ImportPreview } from './ImportTypes';
import { ImportColumnMapper } from './ImportColumnMapper';
import { ImportDataPreviewGrid } from './ImportDataPreviewGrid';
import { ImportCleanupOptions, type ImportCleanupOptionsState } from './ImportCleanupOptions';

/** One table of the review (a CSV file, or a sheet of a workbook): being read, ready to be edited, or unreadable */
export type FileReview = {
  /** The file (the workbook for a sheet) */
  file: File;
  /** What the tab says and what the settings are keyed by: the file name, or the sheet name */
  name: string;
  /** What is shown beside the name once it is known: the size of a file, the rows of a sheet */
  detail: string;
  status: 'reading' | 'ready' | 'error';
  /** Bytes read so far, for the progress bar, out of `size` (0 when the source cannot say: no bar is shown then) */
  bytesRead: number;
  size: number;
  preview?: ImportPreview;
  mappings?: Record<string, ImportColumnMapping>;
  error?: string;
};

type Props = {
  reviews: FileReview[];
  selectedName: string;
  /** What the tables are called in the tab row: "FILES" for CSV files, "SHEETS" for a workbook */
  unitLabel?: string;
  /** Leave out the tab row while there is only one table: a tab that says "FILES (1)" tells nothing */
  hideSingleTab?: boolean;
  /** Offer the Attachment type in the column types (a review of a zip) */
  allowAttachment?: boolean;
  onSelect: (fileName: string) => void;
  onMappingChange: (fileName: string, key: string, patch: Partial<ImportColumnMapping>) => void;
  /** The cleaning switches of a file (the shared ones while they apply to all tables) */
  cleanupOf: (fileName: string) => ImportCleanupOptionsState;
  onCleanupChange: (fileName: string, next: ImportCleanupOptionsState) => void;
  /** When on, one set of switches is used for every table; when off, each table has its own */
  applyToAll: boolean;
  onApplyToAllChange: (value: boolean) => void;
};

/**
 * The review of the Multiple CSV import: a tab per file, and for the selected file the columns to import (the include
 * checkbox, title, type and default value, as in the Single review) and the first rows of the data.
 */
export const ImportCsvReview: React.FC<Props> = ({ reviews, selectedName, unitLabel = 'FILES', hideSingleTab = false, allowAttachment = false, onSelect, onMappingChange, cleanupOf, onCleanupChange, applyToAll, onApplyToAllChange }) => {
  const selected = reviews.find((r) => r.name === selectedName) ?? reviews[0];

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Browser-style tabs: the selected one is joined to the panel below it. The scroller sits 1px over the line of the
          bar so the selected tab can cover that line (a scroller clips whatever leaves it, so it cannot be done from the tab) */}
      {!(hideSingleTab && reviews.length === 1) && <div className="shrink-0 border-b bg-gray-50">
        <div className="flex items-end gap-1 px-4 pt-3 overflow-x-auto -mb-px" role="tablist" aria-label="Files">
          <span className="self-center pb-2 pr-2 text-xs font-semibold text-secondary shrink-0">{unitLabel} ({reviews.length})</span>
          {reviews.map((review) => {
            const active = review.name === selected?.name;
            const percent = review.size > 0 ? Math.min(100, Math.round((review.bytesRead / review.size) * 100)) : 100;
            return (
              <button
                key={review.name}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelect(review.name)}
                className={`relative shrink-0 flex items-center gap-2 rounded-t-xl border px-4 py-2 text-sm ${
                  active
                    ? 'border-green-200 border-t-[3px] border-t-green-600 border-b-(--color-card) bg-(--color-card) text-green-600 font-semibold shadow-[0_-3px_8px_-2px_rgba(0,0,0,0.14)]'
                    : 'border-transparent text-secondary hover:bg-(--color-hover-bg) hover:text-foreground'
                }`}
              >
                <span className="max-w-[200px] truncate">{review.name}</span>
                {review.detail && <span className="text-xs text-secondary font-normal">{review.detail}</span>}
                {review.status === 'ready' && <Check className="w-3.5 h-3.5 text-green-600" aria-label="Ready" />}
                {review.status === 'reading' && <Loader2 className="w-3.5 h-3.5 animate-spin text-secondary" aria-label="Reading" />}
                {review.status === 'error' && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-label="Cannot be read" />}
                {review.status === 'reading' && review.size > 0 && (
                  <span className="absolute left-3 right-3 bottom-1 h-[3px] rounded bg-gray-200 overflow-hidden" aria-hidden="true">
                    <span className="block h-full bg-green-500" style={{ width: `${percent}%` }} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>}

      {selected?.status === 'ready' && selected.preview && selected.mappings ? (
        <div className="flex-1 grid grid-cols-1 gap-6 lg:gap-0 min-h-0 overflow-y-auto lg:overflow-hidden lg:grid-cols-[44%_56%] lg:grid-rows-[minmax(0,1fr)]">
          <div className="p-6 bg-(--color-card) flex flex-col lg:min-h-0 lg:overflow-hidden lg:border-r">
            <div className="shrink-0">
            <ImportCleanupOptions
              value={cleanupOf(selected.name)}
              onChange={(next) => onCleanupChange(selected.name, next)}
              scope={
                reviews.length > 1
                  ? { all: applyToAll, onChange: onApplyToAllChange }
                  : undefined
              }
            />
            </div>
            <div className="mt-4 shrink-0" />
            <ImportColumnMapper
              preview={selected.preview}
              mappings={selected.mappings}
              allowAttachment={allowAttachment}
              onChange={(key, patch) => onMappingChange(selected.name, key, patch)}
            />
          </div>
          <div className="p-6 bg-(--color-card) border-t lg:border-t-0 min-h-0 flex flex-col overflow-hidden">
            <ImportDataPreviewGrid
              preview={selected.preview}
              mappings={selected.mappings}
              removeDuplicateRecords={cleanupOf(selected.name).removeDuplicateRecords}
              removeEmptyRows={cleanupOf(selected.name).removeEmptyRows}
              fillHeight
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 p-6">
          {selected?.status === 'error' ? (
            <div className="border border-red-200 bg-red-50/50 rounded-xl p-4 text-sm text-red-700" role="alert">
              The file {selected.name} cannot be read because {(selected.error || 'it is not a valid CSV file').replace(/^the zip has no (.+ file)$/, 'it does not contain a $1')}. Please go back and remove this file to continue.
            </div>
          ) : (
            <div className="border rounded-xl bg-card p-4 text-sm text-secondary">
              Reading {selected?.name}…{selected && selected.size > 0 ? ` ${Math.min(100, Math.round((selected.bytesRead / selected.size) * 100))}%` : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
