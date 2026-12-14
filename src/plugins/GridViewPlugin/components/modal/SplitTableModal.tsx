// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Table2, X } from 'lucide-react';
import { useToast } from '../../../../components/common/Toast';
import { queryKeys } from '../../../../hooks/useApi';
import {
  previewSplitTableService,
  splitTableService,
  type SplitTableParams,
} from '../../../../service/clientService';
import { isFilterComplete, operatorRequiresValue } from '../../../../utils/filterUtils';
import { ImportDataPreviewGrid } from '../../../../components/modals/importer/ImportDataPreviewGrid';

import { SplitTableNotice } from './SplitTableNotice';
import { ExportTableFilterEditor } from '../../../../components/modals/ExportTableFilterEditor';
import type { ExportFieldInfo, ExportFilterCondition } from '../../../../service/baseExportService';

// Split Table dialog (docs/SPLIT_TABLE_PLAN.md): rows chosen with a view-style filter, or columns, are split off
// the table into a new table. The preview comes from the server; nothing is written until "Split Table".

type SplitKind = 'rows' | 'columns';

type SplitCondition = ExportFilterCondition;

interface SplitPreview {
  total_rows: number;
  matched_rows: number;
  new_table: {
    title: string;
    column_count: number;
    row_count: number;
    columns: Array<{ id: string; title: string; uidt: string }>;
    sample_rows: Array<Record<string, unknown>>;
  };
  errors: string[];
  warnings: string[];
}

interface SplitTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  tableData?: { model: any; columns: any[]; records: any[] };
  /** Called after a split, so the grid reloads what is left of the table */
  onSplit?: () => void;
  /** Called with the id of the new table when the user chooses to open it from the result screen */
  onOpenTable?: (newTableId: string) => void;
}

// Field types the row filter offers: the ones the server filters (the same as the table view filter) that need no
// special value editor. Links, lookups and dates are not offered yet.
const FILTERABLE_UIDT = new Set([
  'text', 'email', 'url', 'uuid', 'longText', 'number', 'decimal', 'currency', 'percent', 'year', 'rating',
  'duration', 'select', 'multiSelect', 'boolean',
]);

const inputClass =
  'min-w-0 w-full rounded-xl border bg-background px-3 py-1.5 text-sm text-primary placeholder-gray-400 focus:border-brand-600 focus:outline-none';

// Fields that depend on other tables stay where they are: they are never part of a split
const NOT_SPLIT_UIDT = new Set(['links', 'lookup', 'rollup', 'formula']);

const FILTER_REQUIRED = 'Add a filter to choose the rows.';
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const uidtOf = (c: any): string => String(c?.uidt ?? c?.type ?? '');
const isSystem = (c: any): boolean => Boolean(c?.system);

const optionsOf = (c: any): string[] => {
  const raw = c?.meta?.options ?? c?.options ?? c?.config?.options ?? [];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((o: any) => (typeof o === 'string' ? o : (o?.title ?? o?.value ?? o?.option ?? '')))
    .map(String)
    .filter(Boolean);
};

/** What the server says is wrong, from an error thrown by the HTTP client */
const problemsOf = (err: any): string[] => {
  const raw = err?.details ?? err?.error?.details ?? err?.response?.data?.error?.details;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      /* not a list */
    }
  }
  const data = err?.response?.data?.data;
  if (Array.isArray(data)) return data.map(String);
  const message = err?.message ?? err?.error?.message ?? err?.response?.data?.error?.message;
  return [typeof message === 'string' && message ? message : 'The table could not be split.'];
};

interface SplitOutcome {
  count: number;
  kind: SplitKind;
  title: string;
  id: string;
}

interface SplitParamsInput {
  kind: SplitKind;
  title: string;
  removeFromSource: boolean;
  conditions: SplitCondition[];
  columnIds: string[];
  includeData: boolean;
  confirm: boolean;
}

const toFilterCondition = (c: SplitCondition, i: number) => ({
  column: c.column,
  operator: c.operator,
  value: operatorRequiresValue(c.operator) ? c.value.trim() : '',
  ...(i > 0 ? { logic: c.logic ?? 'AND' } : {}),
});

const buildSplitParams = (input: SplitParamsInput): SplitTableParams => {
  const base = { kind: input.kind, new_table_title: input.title.trim(), remove_from_source: input.removeFromSource } as SplitTableParams;
  if (input.kind === 'rows') {
    base.filter = { conditions: input.conditions.map(toFilterCondition) };
  } else {
    base.column_ids = input.columnIds;
    base.include_data = input.includeData;
  }
  if (input.confirm) base.confirm_data_loss = true;
  return base;
};

const collectErrors = (
  kind: SplitKind,
  conditionCount: number,
  columnCount: number,
  title: string,
  previewFailed: string[],
  preview: SplitPreview | null,
): string[] => {
  const list: string[] = [];
  if (kind === 'rows' && conditionCount === 0) list.push(FILTER_REQUIRED);
  if (kind === 'columns' && columnCount === 0) list.push('Choose at least one column.');
  if (!title.trim()) list.push('Enter a name for the new table.');
  return [...list, ...previewFailed, ...(preview?.errors ?? [])];
};

// Problems with the new table's name are shown under the name field; everything else in the strip at the bottom
const isNameProblem = (e: string) => /^(A table with this name|Enter a name for the new table|The name of the new table)/.test(e);

const outcomeOf = (res: any, kind: SplitKind, title: string): SplitOutcome => {
  const result = res?.data ?? res;
  return {
    count: Number(result?.count ?? 0),
    kind,
    title: String(result?.new_table?.model?.title ?? title.trim()),
    id: String(result?.new_table?.model?.id ?? ''),
  };
};

const countLabel = (n: number, kind: SplitKind) => (kind === 'rows' ? plural(n, 'row', 'rows') : plural(n, 'column', 'columns'));

const filterMessageOf = (conditionCount: number, incompleteCount: number): string => {
  if (conditionCount === 0) return FILTER_REQUIRED;
  if (incompleteCount === 1) return 'A filter has no value. Enter a value or remove it.';
  return `${incompleteCount} filters have no value. Enter a value or remove them.`;
};

const fetchPreview = async (
  tableId: string,
  params: SplitTableParams,
): Promise<{ preview: SplitPreview | null; failed: string[] }> => {
  try {
    const res: any = await previewSplitTableService(tableId, params);
    return { preview: (res?.data ?? res) as SplitPreview, failed: [] };
  } catch (err) {
    return { preview: null, failed: problemsOf(err) };
  }
};

interface SplitPreviewArgs {
  isOpen: boolean;
  done: SplitOutcome | null;
  tableId: string;
  kind: SplitKind;
  completeCount: number;
  filterIncomplete: boolean;
  buildParams: (confirm?: boolean) => SplitTableParams;
}

// The preview: asked again, after a short pause, whenever the choices change
const useSplitPreview = ({ isOpen, done, tableId, kind, completeCount, filterIncomplete, buildParams }: SplitPreviewArgs) => {
  const [preview, setPreview] = useState<SplitPreview | null>(null);
  const [previewFailed, setPreviewFailed] = useState<string[]>([]);
  const requestId = useRef(0);
  useEffect(() => {
    if (!isOpen || done || !tableId) return;
    if (kind === 'rows' && (completeCount === 0 || filterIncomplete)) {
      setPreview(null);
      setPreviewFailed([]);
      return;
    }
    const id = ++requestId.current;
    const timer = window.setTimeout(async () => {
      const result = await fetchPreview(tableId, buildParams());
      if (id !== requestId.current) return;
      setPreview(result.preview);
      setPreviewFailed(result.failed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [isOpen, done, tableId, kind, completeCount, filterIncomplete, buildParams]);
  return { preview, setPreview, previewFailed, setPreviewFailed };
};

// The table's fields, sorted and grouped by what the dialog can do with them
const useSplitColumns = (columns: any[] | undefined, removeFromSource: boolean) => {
  // User fields in table order; the first one is the display (title) column and stays
  const userColumns = useMemo(
    () =>
      (columns ?? [])
        .filter((c) => !isSystem(c))
        .sort((a, b) => Number(a.order_index ?? 0) - Number(b.order_index ?? 0)),
    [columns],
  );
  const splittable = useMemo(() => userColumns.filter((c) => !NOT_SPLIT_UIDT.has(uidtOf(c))), [userColumns]);
  const displayColumnId = userColumns[0]?.id ? String(userColumns[0].id) : '';
  const filterColumns = useMemo(() => userColumns.filter((c) => FILTERABLE_UIDT.has(uidtOf(c))), [userColumns]);
  const filterFields = useMemo<ExportFieldInfo[]>(
    () => filterColumns.map((c) => ({ id: String(c.id), title: String(c.title), uidt: uidtOf(c), options: optionsOf(c) })),
    [filterColumns],
  );
  // The display column has to stay in the existing table, so it can only be chosen when nothing is removed from it
  const pickable = useMemo(
    () => splittable.filter((c) => !removeFromSource || String(c.id) !== displayColumnId),
    [splittable, displayColumnId, removeFromSource],
  );
  return { splittable, displayColumnId, filterColumns, filterFields, pickable };
};

const SplitDoneScreen: React.FC<Readonly<{
  done: SplitOutcome;
  removeFromSource: boolean;
  tableTitle: string;
  onClose: () => void;
  onOpenTable?: (newTableId: string) => void;
}>> = ({ done, removeFromSource, tableTitle, onClose, onOpenTable }) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
      <Table2 className="h-6 w-6" />
    </div>
    <h3 className="text-lg font-semibold text-foreground">
      {done.count} {countLabel(done.count, done.kind)} split off
    </h3>
    <p className="text-sm text-secondary">
      They are now in the new table <b>{done.title}</b>
      {removeFromSource ? <>, and were removed from <b>{tableTitle}</b>.</> : <>, and stay in <b>{tableTitle}</b>.</>}
    </p>
    <div className="mt-2 flex items-center gap-3">
      <button type="button" onClick={onClose} className="rounded-xl border bg-card px-8 py-2 text-gray-700 hover:bg-gray-50">Done</button>
      {onOpenTable && done.id && (
        <button type="button" onClick={() => { onClose(); onOpenTable(done.id); }} className="btn-primary rounded-xl px-8 py-2 font-medium">Open new table</button>
      )}
    </div>
  </div>
);

const SplitKindPicker: React.FC<Readonly<{ kind: SplitKind; onChange: (k: SplitKind) => void }>> = ({ kind, onChange }) => (
  <section>
    <h3 className="mb-2 text-sm font-semibold text-foreground">Split by</h3>
    <div className="flex items-center gap-6">
      {(['rows', 'columns'] as SplitKind[]).map((k) => (
        <label key={k} className="flex cursor-pointer items-center gap-3 py-1">
          <input type="radio" name="split-kind" checked={kind === k} onChange={() => onChange(k)} className="radio-primary-brand" />
          <span className="text-sm text-foreground">{k === 'rows' ? 'Rows' : 'Columns'}</span>
        </label>
      ))}
    </div>
  </section>
);

const RowsSection: React.FC<Readonly<{
  filterColumnCount: number;
  filterFields: ExportFieldInfo[];
  conditions: SplitCondition[];
  onChange: (c: SplitCondition[]) => void;
  incompleteCount: number;
  preview: SplitPreview | null;
}>> = ({ filterColumnCount, filterFields, conditions, onChange, incompleteCount, preview }) => {
  const filterIncomplete = incompleteCount > 0;
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-foreground">
        Filter rows
      </h3>
      {filterColumnCount === 0 ? (
        <p className="text-sm text-secondary">This table has no field that a row filter can use.</p>
      ) : (
        <div className="flex flex-col gap-2">
          <ExportTableFilterEditor fields={filterFields} conditions={conditions} onChange={onChange} blankRow />
          {(filterIncomplete || conditions.length === 0) && (
            <div role="alert" className="flex items-start gap-1.5 text-xs text-red-600">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>{filterMessageOf(conditions.length, incompleteCount)}</p>
            </div>
          )}
          {preview && !filterIncomplete && (
            <p className="text-xs text-secondary">
              {preview.matched_rows} of {preview.total_rows} rows match
            </p>
          )}
        </div>
      )}
    </section>
  );
};

const ColumnsSection: React.FC<Readonly<{
  splittable: any[];
  pickableCount: number;
  columnIds: string[];
  removeFromSource: boolean;
  displayColumnId: string;
  onToggle: (id: string) => void;
  onSelectAll: (allPicked: boolean) => void;
}>> = ({ splittable, pickableCount, columnIds, removeFromSource, displayColumnId, onToggle, onSelectAll }) => {
  const allPicked = pickableCount > 0 && columnIds.length === pickableCount;
  return (
    <section>
      <h3 className="text-sm font-semibold text-foreground">Columns to split off</h3>
      <p className="mb-2 text-sm text-secondary">Select one or more columns to put in the new table.</p>
      <div className="rounded-xl border bg-card p-3">
        <div className="mb-3 flex items-center justify-between gap-2 border-b pb-3">
          <label className="flex cursor-pointer items-center gap-3">
            <input type="checkbox" checked={allPicked} onChange={() => onSelectAll(allPicked)} className="checkbox-primary-brand" />
            <span className="text-sm font-medium text-foreground">Select all</span>
          </label>
          <span className="text-xs text-secondary">{columnIds.length} selected</span>
        </div>
        <div className="flex max-h-56 flex-col gap-y-1 overflow-y-auto pr-1">
          {splittable.map((c) => {
            const id = String(c.id);
            const isDisplay = removeFromSource && id === displayColumnId;
            return (
              <label key={id} className={`flex items-center gap-3 rounded-lg px-2 py-2 ${isDisplay ? 'cursor-not-allowed text-gray-400' : 'cursor-pointer hover:bg-muted/50'}`}>
                <input type="checkbox" disabled={isDisplay} checked={columnIds.includes(id)} onChange={() => onToggle(id)} className="checkbox-primary-brand" />
                <span className="min-w-0 flex-1 truncate text-sm" title={c.title}>
                  {c.title}
                  {isDisplay && <small className="ml-1 text-secondary">(display column – stays in this table)</small>}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </section>
  );
};

const DataSection: React.FC<Readonly<{
  includeData: boolean;
  removeFromSource: boolean;
  tableTitle: string;
  onChange: (include: boolean) => void;
}>> = ({ includeData, removeFromSource, tableTitle, onChange }) => {
  const noDataNote = removeFromSource
    ? 'The new table gets empty columns; the values are deleted'
    : `The new table gets empty columns; the values stay in “${tableTitle}”`;
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-foreground">Data</h3>
      <label className="flex cursor-pointer items-start gap-3 py-1">
        <input type="radio" name="split-data" checked={includeData} onChange={() => onChange(true)} className="radio-primary-brand mt-1" />
        <span className="text-sm text-foreground">Include data<small className="block text-secondary">The values go into the new table</small></span>
      </label>
      <label className="flex cursor-pointer items-start gap-3 py-1">
        <input type="radio" name="split-data" checked={!includeData} onChange={() => onChange(false)} className="radio-primary-brand mt-1" />
        <span className="text-sm text-foreground">Don’t include data<small className="block text-secondary">{noDataNote}</small></span>
      </label>
    </section>
  );
};

const PreviewPane: React.FC<Readonly<{ preview: SplitPreview | null; kind: SplitKind }>> = ({ preview, kind }) => {
  const previewColumns = preview?.new_table.columns ?? [];
  return (
    <div className="flex min-h-0 flex-col overflow-hidden px-6 py-5">
      {preview && previewColumns.length > 0 ? (
        // The same grid as the import dialog's "Data preview"
        <ImportDataPreviewGrid
          fillHeight
          sourceLabel="the new table"
          mappings={{}}
          preview={{
            columns: previewColumns.map((c) => ({ key: c.id, label: c.title })),
            rows: preview.new_table.sample_rows,
            totalRows: preview.new_table.row_count,
          }}
        />
      ) : (
        <p className="text-sm text-secondary">
          {kind === 'rows' ? 'Add a filter to see which rows go to the new table.' : 'Choose columns to see the new table.'}
        </p>
      )}
    </div>
  );
};

/** One place for every note and error */
const SplitNotes: React.FC<Readonly<{
  otherErrors: string[];
  warnings: string[];
  dataLoss: boolean;
  showDetails: boolean;
  onToggle: () => void;
  ack: boolean;
  onAck: (value: boolean) => void;
}>> = ({ otherErrors, warnings, dataLoss, showDetails, onToggle, ack, onAck }) => {
  if (otherErrors.length === 0 && warnings.length === 0 && !dataLoss) return null;
  return (
    <div className="shrink-0 border-t px-4 pb-3 pt-3 text-xs">
      {otherErrors.length > 0 ? (
        <p className="truncate text-red-600" role="alert">
          {otherErrors[0]}
          {otherErrors.length > 1 ? ` (and ${otherErrors.length - 1} more)` : ''}
        </p>
      ) : (
        <SplitTableNotice notes={warnings} expanded={showDetails} onToggle={onToggle} requireAck={dataLoss} acked={ack} onAck={onAck} />
      )}
    </div>
  );
};

export const SplitTableModal: React.FC<Readonly<SplitTableModalProps>> = ({ isOpen, onClose, tableData, onSplit, onOpenTable }) => {
  const toast = useToast();
  const queryClient = useQueryClient();

  const model = tableData?.model;
  const tableId = String(model?.id ?? '');
  const baseId = String(model?.base_id ?? '');
  const tableTitle = String(model?.title ?? 'table');

  const [removeFromSource, setRemoveFromSource] = useState(false);
  const { splittable, displayColumnId, filterColumns, filterFields, pickable } = useSplitColumns(tableData?.columns, removeFromSource);

  const [kind, setKind] = useState<SplitKind>('rows');
  const [conditions, setConditions] = useState<SplitCondition[]>([]);
  const [columnIds, setColumnIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [includeData, setIncludeData] = useState(true);
  const [ack, setAck] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<SplitOutcome | null>(null);

  const completeConditions = useMemo(
    () => conditions.filter((c) => isFilterComplete({ column: c.column, operator: c.operator, value: c.value })),
    [conditions],
  );
  const incompleteCount = conditions.length - completeConditions.length;
  const filterIncomplete = kind === 'rows' && incompleteCount > 0;

  const buildParams = useCallback(
    (confirm = false): SplitTableParams =>
      buildSplitParams({ kind, title, removeFromSource, conditions: completeConditions, columnIds, includeData, confirm }),
    [kind, title, completeConditions, columnIds, includeData, removeFromSource],
  );

  const { preview, setPreview, previewFailed, setPreviewFailed } = useSplitPreview({
    isOpen,
    done,
    tableId,
    kind,
    completeCount: completeConditions.length,
    filterIncomplete,
    buildParams,
  });

  // Start fresh every time the dialog opens
  useEffect(() => {
    if (!isOpen) return;
    setKind('rows');
    setConditions([]);
    setColumnIds([]);
    setTitle(`${tableTitle} – split`);
    setIncludeData(true);
    setRemoveFromSource(false);
    setAck(false);
    setShowDetails(false);
    setPreview(null);
    setPreviewFailed([]);
    setDone(null);
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tableId]);

  const errors = useMemo(
    () => collectErrors(kind, conditions.length, columnIds.length, title, previewFailed, preview),
    [kind, conditions.length, columnIds.length, title, previewFailed, preview],
  );
  const nameErrors = errors.filter(isNameProblem);
  const otherErrors = errors.filter((e) => !isNameProblem(e) && e !== FILTER_REQUIRED);
  const warnings = preview?.warnings ?? [];
  const dataLoss = kind === 'columns' && removeFromSource && !includeData && columnIds.length > 0;
  const canSplit = !busy && errors.length === 0 && !filterIncomplete && Boolean(preview) && (!dataLoss || ack);

  const finishSplit = (outcome: SplitOutcome) => {
    if (onOpenTable && outcome.id) {
      // Go straight to the new table; a toast says what happened
      toast.success(`${outcome.count} ${countLabel(outcome.count, kind)} split into “${outcome.title}”.`);
      onClose();
      onOpenTable(outcome.id);
    } else {
      setDone(outcome);
    }
  };

  const handleSplit = async () => {
    if (!canSplit) return;
    setBusy(true);
    try {
      const res: any = await splitTableService(tableId, buildParams(dataLoss));
      const outcome = outcomeOf(res, kind, title);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tables(baseId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
      void queryClient.invalidateQueries({ queryKey: ['tables', tableId] });
      finishSplit(outcome);
      onSplit?.();
    } catch (err) {
      const problems = problemsOf(err);
      toast.error(problems[0], { title: 'Split failed' });
      setPreviewFailed(problems);
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) return null;

  const toggleColumn = (id: string) => {
    setAck(false);
    setColumnIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };
  const selectAll = (allPicked: boolean) => {
    setAck(false);
    setColumnIds(allPicked ? [] : pickable.map((c) => String(c.id)));
  };
  const changeKind = (k: SplitKind) => {
    setKind(k);
    setAck(false);
  };
  const changeRemove = (remove: boolean) => {
    setRemoveFromSource(remove);
    setAck(false);
    if (remove) setColumnIds((ids) => ids.filter((id) => id !== displayColumnId));
  };
  const changeIncludeData = (include: boolean) => {
    setIncludeData(include);
    setAck(false);
  };

  return createPortal(
    <div className="fixed inset-0 z-10040 flex items-center justify-center p-4">
      <button type="button" aria-label="Close split table" className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} />

      <dialog
        open
        aria-label="Split Table"
        className="relative z-10041 m-0 flex h-[min(760px,94vh)] w-[min(980px,100%)] flex-col overflow-hidden rounded-2xl bg-card p-0 text-[inherit] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b px-6 py-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <Table2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">Split Table: {tableTitle}</h2>
              <p className="text-sm text-secondary">Split part of this table into a new table.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-xl p-2 text-secondary transition-colors hover:bg-gray-100 hover:text-primary">
            <X className="h-5 w-5" />
          </button>
        </div>

        {done ? (
          <SplitDoneScreen done={done} removeFromSource={removeFromSource} tableTitle={tableTitle} onClose={onClose} onOpenTable={onOpenTable} />
        ) : (
          <>
            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[500px_1fr]">
              <div className="flex flex-col gap-y-5 overflow-y-auto border-r px-6 py-5">
                <SplitKindPicker kind={kind} onChange={changeKind} />

                {kind === 'rows' ? (
                  <RowsSection
                    filterColumnCount={filterColumns.length}
                    filterFields={filterFields}
                    conditions={conditions}
                    onChange={setConditions}
                    incompleteCount={incompleteCount}
                    preview={preview}
                  />
                ) : (
                  <ColumnsSection
                    splittable={splittable}
                    pickableCount={pickable.length}
                    columnIds={columnIds}
                    removeFromSource={removeFromSource}
                    displayColumnId={displayColumnId}
                    onToggle={toggleColumn}
                    onSelectAll={selectAll}
                  />
                )}

                <section>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">New table name</h3>
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="New table name" aria-invalid={nameErrors.length > 0} className={`${inputClass}${nameErrors.length > 0 ? ' border-red-500' : ''}`} />
                  {nameErrors.length > 0 && <p className="mt-1 text-xs text-red-600" role="alert">{nameErrors[0]}</p>}
                </section>

                <section>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">Existing table</h3>
                  <label className="flex cursor-pointer items-start gap-3 py-1">
                    <input type="radio" name="split-remove" checked={!removeFromSource} onChange={() => changeRemove(false)} className="radio-primary-brand mt-1" />
                    <span className="text-sm text-foreground">Keep in “{tableTitle}”<small className="block text-secondary">“{tableTitle}” stays as it is</small></span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-3 py-1">
                    <input type="radio" name="split-remove" checked={removeFromSource} onChange={() => changeRemove(true)} className="radio-primary-brand mt-1" />
                    <span className="text-sm text-foreground">Remove from “{tableTitle}”<small className="block text-secondary">Only the new table has them afterwards</small></span>
                  </label>
                </section>

                {kind === 'columns' && (
                  <DataSection includeData={includeData} removeFromSource={removeFromSource} tableTitle={tableTitle} onChange={changeIncludeData} />
                )}
              </div>

              <PreviewPane preview={preview} kind={kind} />
            </div>

            <SplitNotes
              otherErrors={otherErrors}
              warnings={warnings}
              dataLoss={dataLoss}
              showDetails={showDetails}
              onToggle={() => setShowDetails((v) => !v)}
              ack={ack}
              onAck={setAck}
            />

            <div className="flex shrink-0 items-center justify-end gap-3 border-t p-4">
              <button type="button" onClick={onClose} className="rounded-xl border bg-card px-8 py-2 text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="button" onClick={() => void handleSplit()} disabled={!canSplit} className="btn-primary rounded-xl px-8 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? 'Splitting…' : 'Split Table'}
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>,
    document.body,
  );
};

export default SplitTableModal;
