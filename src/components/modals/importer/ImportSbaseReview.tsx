// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo } from 'react';
import { Check } from 'lucide-react';
import { ImportDataPreviewGrid } from './ImportDataPreviewGrid';
import { SbaseFieldList } from './SbaseFieldList';
import { ImportCleanupOptions, type ImportCleanupOptionsState } from './ImportCleanupOptions';
import type { OpenedSbase } from './sbaseFile';
import { buildSbaseTablePreview } from './sbasePreview';
import { resolveTypeChanges } from './sbaseFieldType';
import { NO_SBASE_CLEANUP, type ResolvedSelection, type SbaseSelection } from './sbaseSelection';

type Props = {
  opened: OpenedSbase;
  selection: SbaseSelection;
  resolved: ResolvedSelection;
  includeData: boolean;
  selectedTable: string;
  onSelectTable: (key: string) => void;
  onToggleField: (tableKey: string, fieldKey: string) => void;
  onFieldTitle: (tableKey: string, fieldKey: string, title: string) => void;
  onFieldType: (tableKey: string, fieldKey: string, uidt: string) => void;
  onFieldDefault: (tableKey: string, fieldKey: string, value: string) => void;
  /** The cleaning switches of a table (the shared ones while they apply to all tables) */
  onCleanupChange: (tableKey: string, next: ImportCleanupOptionsState) => void;
  applyToAll: boolean;
  onApplyToAllChange: (value: boolean) => void;
};


/**
 * The review of a Sereni Base import: a tab per table (with an include checkbox), the fields of the selected table, the first
 * rows of its data, and a summary of the whole file with what will not be imported and what blocks the import. The file decides
 * the types and there is nothing to clean, so only what is imported and the titles can be changed.
 */
export const ImportSbaseReview: React.FC<Props> = ({ opened, selection, resolved, includeData, selectedTable, onSelectTable, onToggleField, onFieldTitle, onFieldType, onFieldDefault, onCleanupChange, applyToAll, onApplyToAllChange }) => {
  const tables = opened.doc.schema.tables;
  const table = tables.find((t) => t.key === selectedTable) ?? tables[0];
  const typeChanges = useMemo(() => resolveTypeChanges(opened.doc, selection, resolved), [opened, selection, resolved]);
  const { preview, mappings } = useMemo(() => buildSbaseTablePreview(opened, table, selection, resolved, includeData, typeChanges.newType), [opened, table, selection, resolved, includeData, typeChanges]);
  const included = resolved.tableIncluded[table.key];
  const choice = selection.tables[table.key];

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="shrink-0 border-b bg-gray-50">
        <div className="flex items-end gap-1 px-4 pt-3 overflow-x-auto -mb-px" role="tablist" aria-label="Tables">
          <span className="self-center pb-2 pr-2 text-xs font-semibold text-secondary shrink-0">TABLES ({tables.length})</span>
          {tables.map((t) => {
            const active = t.key === table.key;
            const rowCount = includeData ? opened.doc.data?.row_counts?.[t.key] ?? opened.doc.data?.tables?.[t.key]?.rows.length ?? 0 : null;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectTable(t.key)}
                className={`relative shrink-0 flex items-center gap-2 rounded-t-xl border px-4 py-2 text-sm ${
                  active
                    ? 'border-green-200 border-t-[3px] border-t-green-600 border-b-(--color-card) bg-(--color-card) text-green-600 font-semibold shadow-[0_-3px_8px_-2px_rgba(0,0,0,0.14)]'
                    : 'border-transparent text-secondary hover:bg-(--color-hover-bg) hover:text-foreground'
                }`}
              >
                <span className="max-w-[200px] truncate">{selection.tables[t.key]?.title ?? t.title}</span>
                {rowCount !== null && <span className="text-xs text-secondary font-normal">{rowCount.toLocaleString()} {rowCount === 1 ? 'row' : 'rows'}</span>}
                <Check className="w-3.5 h-3.5 text-green-600" aria-label="Ready" />
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 gap-6 lg:gap-0 min-h-0 overflow-y-auto lg:overflow-hidden lg:grid-cols-[44%_56%] lg:grid-rows-[minmax(0,1fr)]">
        <div className="p-6 bg-(--color-card) flex flex-col lg:min-h-0 lg:overflow-hidden lg:border-r">
          <div className="shrink-0">
          <ImportCleanupOptions
            value={choice?.settings ?? NO_SBASE_CLEANUP}
            onChange={(next) => onCleanupChange(table.key, next)}
            scope={tables.length > 1 ? { all: applyToAll, onChange: onApplyToAllChange } : undefined}
          />
          </div>
          <div className="mt-4 shrink-0" />
          {included || resolved.reasons[table.key] ? (
            <SbaseFieldList
              table={table}
              selection={selection}
              resolved={resolved}
              onToggle={(fieldKey) => onToggleField(table.key, fieldKey)}
              onTitle={(fieldKey, title) => onFieldTitle(table.key, fieldKey, title)}
              typeChanges={typeChanges}
              onType={(fieldKey, uidt) => onFieldType(table.key, fieldKey, uidt)}
              onDefault={(fieldKey, value) => onFieldDefault(table.key, fieldKey, value)}
            />
          ) : (
            <p className="text-sm text-secondary border rounded-xl bg-gray-50 p-4">This table is not imported{resolved.reasons[table.key] ? `: ${resolved.reasons[table.key]}` : ''}. Tick its checkbox in the tab to import it.</p>
          )}
        </div>
        <div className="p-6 bg-(--color-card) border-t lg:border-t-0 min-h-0 flex flex-col overflow-hidden">
          <ImportDataPreviewGrid preview={preview} mappings={mappings} fillHeight sourceLabel="Sereni Base file" />
        </div>
      </div>
    </div>
  );
};
