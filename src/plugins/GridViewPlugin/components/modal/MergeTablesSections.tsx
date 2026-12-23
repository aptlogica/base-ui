// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { MergeMatch } from 'serenibase-sdk';
import React from 'react';
import { ChevronDown, ChevronRight, Table2, X } from 'lucide-react';
import { AdvancedDropdown } from '../../../../components/common/dropdown/AdvancedDropdown';
import { ImportDataPreviewGrid } from '../../../../components/modals/importer/ImportDataPreviewGrid';
import { ExportTableFilterEditor } from '../../../../components/modals/ExportTableFilterEditor';
import type { ExportFilterCondition } from '../../../../service/baseExportService';
import { SplitTableNotice } from './SplitTableNotice';
import {
  compatible,
  filterFieldsOf,
  includedColumns,
  INTO_NEW,
  MAP_NEW,
  MAP_SKIP,
  type MergeColumn,
  type MergeKind,
  type MergeOutcome,
  type MergePreview,
  type MergeTableInfo,
  type TableChoice,
  completeConditions,
} from './mergeTablesHelpers';

// The parts of the Merge Tables dialog (docs/MERGE_TABLES_FLOW.md)

export const mergeInputClass =
  'min-w-0 w-full rounded-xl border bg-background px-3 py-1.5 text-sm text-primary placeholder-gray-400 focus:border-brand-600 focus:outline-none';
/** The app's own dropdown (same look as the other dialogs) with a name for screen readers and tests */
const MergeSelect: React.FC<Readonly<{
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  placeholder?: string;
  onChange: (value: string) => void;
  className?: string;
}>> = ({ label, value, options, placeholder, onChange, className = '' }) => (
  <div role="group" aria-label={label} className={`min-w-0 ${className}`}>
    <AdvancedDropdown
      options={options}
      value={value || undefined}
      placeholder={placeholder}
      onChange={(v) => onChange(String(v))}
      searchable={options.length > 8}
      sort={false}
      portal
      menuZIndex={10100}
      closeOnScroll
    />
  </div>
);

const Heading: React.FC<Readonly<{ children: React.ReactNode; hint?: string }>> = ({ children, hint }) => (
  <h3 className="mb-2 text-sm font-semibold text-foreground">
    {children}
    {hint && <span className="ml-1 text-xs font-normal text-secondary">{hint}</span>}
  </h3>
);

const RadioRow: React.FC<Readonly<{
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  note?: string;
  children?: React.ReactNode;
}>> = ({ name, checked, onChange, label, note, children }) => (
  <div className="py-1">
    <label className="flex cursor-pointer items-start gap-3">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="radio-primary-brand mt-1" />
      <span className="text-sm text-foreground">
        {label}
        {note && <small className="block text-secondary">{note}</small>}
      </span>
    </label>
    {children}
  </div>
);

export const MergeKindPicker: React.FC<Readonly<{ kind: MergeKind; onChange: (k: MergeKind) => void }>> = ({ kind, onChange }) => (
  <section>
    <Heading>Merge by</Heading>
    <div className="flex items-center gap-6">
      {(['rows', 'columns'] as MergeKind[]).map((k) => (
        <label key={k} className="flex cursor-pointer items-center gap-3 py-1">
          <input type="radio" name="merge-kind" checked={kind === k} onChange={() => onChange(k)} className="radio-primary-brand" />
          <span className="text-sm text-foreground">{k === 'rows' ? 'Rows' : 'Columns'}</span>
        </label>
      ))}
    </div>
  </section>
);

/** One accordion section: a header button that opens a body with a fixed height that scrolls */
export const Accordion: React.FC<Readonly<{
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}>> = ({ title, summary, open, onToggle, children }) => (
  <div className="my-1.5 overflow-hidden rounded-xl border">
    <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2 bg-muted/30 px-3 py-2 text-left text-sm font-semibold text-foreground">
      {open ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
      {title}
      <span className="text-xs font-normal text-secondary">{summary}</span>
    </button>
    {open && <div className="max-h-44 overflow-y-auto px-3 py-1" data-testid="merge-accordion-body">{children}</div>}
  </div>
);

const rowsAndColumnsLabel = (choice: TableChoice, info: MergeTableInfo, showRows: boolean, showColumns: boolean): string => {
  const rows = completeConditions(choice.conditions).length > 0 ? 'Filtered rows' : 'All rows';
  const cols = choice.columnIds ? `${includedColumns(info, choice).length} of ${info.columns.length} columns` : 'All columns';
  if (!showColumns) return `Rows: ${rows}`;
  return showRows ? `Rows: ${rows} · Columns: ${cols}` : `Columns: ${cols}`;
};

const ColumnChecklist: React.FC<Readonly<{
  columns: MergeColumn[];
  picked: string[] | null;
  onChange: (ids: string[] | null) => void;
}>> = ({ columns, picked, onChange }) => {
  const current = picked ?? columns.map((c) => c.id);
  const all = columns.length > 0 && current.length === columns.length;
  const some = current.length > 0 && !all;
  const toggle = (id: string) => {
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    onChange(next.length === columns.length ? null : next);
  };
  return (
    <div>
      <label className="flex cursor-pointer items-center gap-3 border-b py-1.5">
        <input
          type="checkbox" checked={all} aria-label="Select all columns" onChange={() => onChange(all ? [] : null)}
          ref={(el) => { if (el) el.indeterminate = some; }} className="checkbox-primary-brand"
        />
        <span className="text-sm font-medium">Select all</span>
      </label>
      {columns.map((c) => (
        <label key={c.id} className="flex cursor-pointer items-center gap-3 py-1.5">
          <input type="checkbox" checked={current.includes(c.id)} onChange={() => toggle(c.id)} className="checkbox-primary-brand" />
          <span className="min-w-0 flex-1 truncate text-sm" title={c.title}>{c.title}</span>
        </label>
      ))}
    </div>
  );
};

/** The rows filter and the fields of one table, shown when "Edit" is pressed */
const TableOptions: React.FC<Readonly<{
  info: MergeTableInfo;
  choice: TableChoice;
  showRows: boolean;
  showColumns: boolean;
  onChange: (c: TableChoice) => void;
}>> = ({ info, choice, showRows, showColumns, onChange }) => {
  const fields = filterFieldsOf(info);
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-xl border bg-card p-3">
      {showRows && (
        <div>
          <p className="mb-1.5 text-xs font-semibold text-foreground">Which rows</p>
          {fields.length === 0 ? (
            <p className="text-xs text-secondary">This table has no field that a row filter can use.</p>
          ) : (
            <ExportTableFilterEditor fields={fields} conditions={choice.conditions} onChange={(conditions: ExportFilterCondition[]) => onChange({ ...choice, conditions })} blankRow />
          )}
        </div>
      )}
      {showColumns && (
        <div>
          <p className="mb-1.5 text-xs font-semibold text-foreground">Which columns</p>
          <div className="max-h-40 overflow-y-auto rounded-lg border px-2">
            <ColumnChecklist columns={info.columns} picked={choice.columnIds} onChange={(columnIds) => onChange({ ...choice, columnIds })} />
          </div>
        </div>
      )}
    </div>
  );
};

const TableLine: React.FC<Readonly<{
  info: MergeTableInfo;
  note?: string;
  choice: TableChoice;
  showRows: boolean;
  showColumns: boolean;
  editable: boolean;
  open: boolean;
  onToggle: () => void;
  onChange: (c: TableChoice) => void;
}>> = ({ info, note, choice, showRows, showColumns, editable, open, onToggle, onChange }) => (
  <div className="py-1.5">
    <div className="flex items-center gap-2 text-xs text-secondary">
      <span className="min-w-0 truncate text-sm font-semibold text-foreground" title={info.title}>{info.title}</span>
      {note && <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold leading-none text-emerald-700">{note}</span>}
      {editable && (
        <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`Choose rows and columns of ${info.title}`} className="ml-auto shrink-0 font-semibold text-emerald-700 underline">
          {open ? 'Done' : 'Edit'}
        </button>
      )}
    </div>
    {editable && <p className="mt-0.5 text-xs text-secondary">{rowsAndColumnsLabel(choice, info, showRows, showColumns)}</p>}
    {editable && open && <TableOptions info={info} choice={choice} showRows={showRows} showColumns={showColumns} onChange={onChange} />}
  </div>
);

export interface TablesToMergeProps {
  thisInfo: MergeTableInfo;
  others: Array<{ id: string; title: string }>;
  /** The slots of "Merge with": a table id, or '' for a slot that is not filled yet */
  withIds: string[];
  infos: Record<string, MergeTableInfo>;
  choices: Record<string, TableChoice>;
  kind: MergeKind;
  target: string;
  editing: string | null;
  onEditing: (id: string | null) => void;
  onChoose: (slot: number, id: string) => void;
  onRemove: (slot: number) => void;
  onChoice: (id: string, choice: TableChoice) => void;
}

const emptyChoice: TableChoice = { conditions: [], columnIds: null };

export const TablesToMerge: React.FC<Readonly<TablesToMergeProps>> = ({
  thisInfo, others, withIds, infos, choices, kind, target, editing, onEditing, onChoose, onRemove, onChoice,
}) => {
  // Every table picks its columns under "Edit"; only a rows merge also has a row filter (a columns merge pairs the rows by the match)
  const showRows = kind === 'rows';
  const canEdit = (id: string) => !keepsRows(id);
  const keepsRows = (id: string) => target !== INTO_NEW && target === id;
  const noteOf = (id: string) => (keepsRows(id) ? 'target – keeps its rows' : id === thisInfo.id ? 'this table' : undefined);
  return (
    <section>
      <Heading>Tables to merge</Heading>
      <div className="rounded-xl border bg-card p-3">
        <TableLine
          info={thisInfo} note={noteOf(thisInfo.id)} choice={choices[thisInfo.id] ?? emptyChoice} showRows={showRows} showColumns
          editable={canEdit(thisInfo.id)} open={editing === thisInfo.id} onToggle={() => onEditing(editing === thisInfo.id ? null : thisInfo.id)}
          onChange={(c) => onChoice(thisInfo.id, c)}
        />
        <p className="mt-2 text-xs text-secondary">Merge with <span className="text-[11px]">(choose from the tables of this base)</span></p>
        {withIds.map((id, slot) => {
          const choices_ = others.filter((o) => o.id === id || !withIds.includes(o.id));
          const info = infos[id];
          return (
            <div key={`slot-${slot}-${id}`} className="mt-1.5">
              <div className="flex items-center gap-2">
                <MergeSelect
                  label={`Merge with ${slot + 1}`} value={id} placeholder="Choose a table…" className="flex-1"
                  options={choices_.map((o) => ({ value: o.id, label: o.title }))} onChange={(v) => onChoose(slot, v)}
                />
                <button type="button" aria-label={`Remove table ${slot + 1}`} onClick={() => onRemove(slot)} className="rounded-lg p-1 text-secondary hover:bg-gray-100 hover:text-primary">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {info && (
                <TableLine
                  info={info} note={noteOf(id)} choice={choices[id] ?? emptyChoice} showRows={showRows} showColumns
                  editable={canEdit(id)} open={editing === id} onToggle={() => onEditing(editing === id ? null : id)} onChange={(c) => onChoice(id, c)}
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const MergeIntoSection: React.FC<Readonly<{
  tables: MergeTableInfo[];
  target: string;
  title: string;
  nameError?: string;
  onTarget: (t: string) => void;
  onTitle: (v: string) => void;
}>> = ({ tables, target, title, nameError, onTarget, onTitle }) => (
  <section>
    <Heading>Merge into</Heading>
    <RadioRow name="merge-into" checked={target === INTO_NEW} onChange={() => onTarget(INTO_NEW)} label="A new table" note="nothing existing changes">
      {target === INTO_NEW && (
        <div className="ml-7 mt-1">
          <input type="text" value={title} onChange={(e) => onTitle(e.target.value)} aria-label="New table name" aria-invalid={Boolean(nameError)} className={`${mergeInputClass}${nameError ? ' border-red-500' : ''}`} />
          {nameError && <p className="mt-1 text-xs text-red-600" role="alert">{nameError}</p>}
        </div>
      )}
    </RadioRow>
    {tables.map((t) => (
      <RadioRow key={t.id} name="merge-into" checked={target === t.id} onChange={() => onTarget(t.id)} label={`“${t.title}”`} />
    ))}
  </section>
);

const BaseOptions: React.FC<Readonly<{ value: string; inc: MergeColumn; base: MergeColumn[]; onChange: (v: string) => void; taken: string[] }>> = ({ value, inc, base, onChange, taken }) => (
  <MergeSelect
    label={`Goes to: ${inc.title}`} value={value} className="w-48" onChange={onChange}
    options={[
      ...base.filter((b) => compatible(inc.uidt, b.uidt) && (b.id === value || !taken.includes(b.id))).map((b) => ({ value: b.id, label: b.title })),
      { value: MAP_NEW, label: 'Add as a new column' },
      { value: MAP_SKIP, label: 'Skip' },
    ]}
  />
);

/** Rows merge: one accordion section per table merged in, a scrollable line for each of its fields */
export const ColumnMappingSection: React.FC<Readonly<{
  incoming: MergeTableInfo[];
  includedOf: (t: MergeTableInfo) => MergeColumn[];
  base: MergeColumn[];
  maps: Record<string, Record<string, string>>;
  openIds: Record<string, boolean>;
  targetLabel: string;
  onToggle: (id: string, open: boolean) => void;
  onMap: (tableId: string, columnId: string, value: string) => void;
}>> = ({ incoming, includedOf, base, maps, openIds, targetLabel, onToggle, onMap }) => (
  <section>
    <Heading>Column mapping</Heading>
    {incoming.map((t, i) => {
      const cols = includedOf(t);
      const open = openIds[t.id] ?? i === 0;
      const map = maps[t.id] ?? {};
      return (
        <Accordion key={t.id} title={t.title} summary={`${cols.length} ${cols.length === 1 ? 'column' : 'columns'} → ${targetLabel}`} open={open} onToggle={() => onToggle(t.id, !open)}>
          <table className="w-full text-sm">
            <tbody>
              {cols.map((c) => (
                <tr key={c.id} className="border-b last:border-0">
                  <td className="py-1.5 pr-2">{c.title}</td>
                  <td className="px-1 text-secondary">→</td>
                  <td className="py-1.5">
                    <BaseOptions
                      value={map[c.id] ?? MAP_NEW} inc={c} base={base} onChange={(v) => onMap(t.id, c.id, v)}
                      taken={Object.entries(map).filter(([k, v]) => k !== c.id && v !== MAP_NEW && v !== MAP_SKIP).map(([, v]) => v)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Accordion>
      );
    })}
  </section>
);

/** Columns merge: how the rows of the two tables are put together: by their position, or column to column like a database join */
export const MatchSection: React.FC<Readonly<{
  base: MergeTableInfo;
  other: MergeTableInfo;
  value: MergeMatch;
  onChange: (m: MergeMatch) => void;
}>> = ({ base, other, value, onChange }) => {
  const byColumn = value.mode === 'column';
  const typed = (c: { title: string; uidt: string }) => `${c.title} · ${c.uidt}`;
  return (
    <section>
      <Heading>Match on</Heading>
      <RadioRow
        name="merge-match" checked={!byColumn} onChange={() => onChange({ mode: 'position' })} label="Row position"
        note={`Row 1 of “${other.title}” goes with row 1 of “${base.title}”, row 2 with row 2, and so on (in id order)`}
      />
      <RadioRow
        name="merge-match" checked={byColumn} onChange={() => onChange({ ...value, mode: 'column' })} label="Column to column"
        note="Rows with the same value in the two columns go together, like a database join (both columns need the same type)"
      />
      {byColumn && (
        <div className="mt-1 grid grid-cols-2 gap-2 text-xs text-secondary">
          <span>“{base.title}”</span>
          <span>“{other.title}”</span>
          <MergeSelect
            label={`Match column of ${base.title}`} value={value.base_column_id ?? ''} placeholder="Choose a column…"
            options={base.columns.map((c) => ({ value: c.id, label: typed(c) }))} onChange={(v) => onChange({ ...value, mode: 'column', base_column_id: v })}
          />
          <MergeSelect
            label={`Match column of ${other.title}`} value={value.column_id ?? ''} placeholder="Choose a column…"
            options={other.columns.map((c) => ({ value: c.id, label: typed(c) }))} onChange={(v) => onChange({ ...value, mode: 'column', column_id: v })}
          />
          <p className="col-span-2">A row that matches several rows of “{other.title}” is repeated once for each of them.</p>
        </div>
      )}
    </section>
  );
};

/** Columns merge: which fields of each table merged in are added next to the base table's */
export const UnmatchedSection: React.FC<Readonly<{ value: 'keep' | 'drop' | 'all'; baseTitle: string; onChange: (v: 'keep' | 'drop' | 'all') => void }>> = ({ value, baseTitle, onChange }) => (
  <section>
    <Heading>Rows that don't match</Heading>
    <RadioRow name="merge-unmatched" checked={value === 'keep'} onChange={() => onChange('keep')} label={`Keep all rows of “${baseTitle}”`} note="Rows with no match in the other table are kept, with its columns left blank" />
    <RadioRow name="merge-unmatched" checked={value === 'drop'} onChange={() => onChange('drop')} label="Keep only matching rows" note="Rows that don't have a match in the other table are removed" />
    <RadioRow name="merge-unmatched" checked={value === 'all'} onChange={() => onChange('all')} label="Keep all rows of both tables" note="Nothing is removed. Any missing values are left blank" />
  </section>
);

export const AfterMergeSection: React.FC<Readonly<{ deleteData: boolean; onChange: (v: boolean) => void }>> = ({ deleteData, onChange }) => (
  <section>
    <Heading>After the merge</Heading>
    <RadioRow name="merge-after" checked={!deleteData} onChange={() => onChange(false)} label="Keep data" note="The tables stay as they are" />
    <RadioRow name="merge-after" checked={deleteData} onChange={() => onChange(true)} label="Delete data" note="The merged data is deleted from the tables; only the new table has it" />
  </section>
);

const SOURCE_KEY = '__from_table';

const TINTS = [
  { cell: 'bg-emerald-50', head: '!bg-emerald-100', chip: 'bg-emerald-100 text-emerald-800' },
  { cell: 'bg-amber-50', head: '!bg-amber-100', chip: 'bg-amber-100 text-amber-800' },
];

export const MergePreviewPane: React.FC<Readonly<{ preview: MergePreview | null; thisTitle?: string; byColumn?: boolean }>> = ({ preview, thisTitle, byColumn = false }) => {
  const problems = preview?.errors ?? [];
  const columns = preview?.result.columns ?? [];
  const result = preview?.result;
  const kind = preview?.kind;
  // A rows merge shows which table each row comes from, so the rows that are added can be told from the ones that were there
  const sources = result?.sample_row_tables ?? [];
  const showSource = kind === 'rows' && new Set(sources).size > 1;
  const previewColumns = [...(showSource ? [{ key: SOURCE_KEY, label: 'From table' }] : []), ...columns.map((c) => ({ key: c.id, label: c.title }))];
  const previewRows = showSource ? (result?.sample_rows ?? []).map((r, i) => ({ [SOURCE_KEY]: sources[i], ...r })) : (result?.sample_rows ?? []);
  // Every table gets one tint (this table first), used for its rows (rows merge) or for its columns (columns merge)
  // Into an existing table its own rows come first and the added rows follow; otherwise this table comes first
  const first = kind === 'rows' && result?.existing ? result.title : thisTitle;
  const names = [...new Set([...(first ? [first] : []), ...(kind === 'rows' ? sources : columns.map((c) => c.from_table))].filter(Boolean))];
  const tintOf = (name?: string) => TINTS[Math.max(0, names.indexOf(name ?? '')) % TINTS.length];
  const fromOf = new Map(columns.map((c) => [c.id, c.from_table]));
  const tinted = names.length > 1 && (showSource || kind === 'columns');
  const columnClassName = tinted && kind === 'columns' ? (key: string) => tintOf(fromOf.get(key)).cell : undefined;
  const rowClassName = tinted && kind === 'rows' ? (row: Record<string, unknown>) => tintOf(String(row[SOURCE_KEY] ?? '')).cell : undefined;
  const explain = kind === 'rows'
    ? (result?.existing
      ? `The existing rows of “${names[0]}” come first, followed by the ${result.added_rows} rows added from “${names[1]}”. Each row is coloured by the table it comes from.`
      : `The rows of “${names[0]}” come first, followed by the rows of “${names[1]}”. Each row is coloured by the table it comes from.`)
    : `The columns of “${names[1]}” are added next to the columns of “${names[0]}”, ${byColumn ? 'joined on the match columns (a row that matches several rows is repeated)' : 'row by row (first with first, second with second…)'}. Rows with no match get blank values.`;
  const legend = tinted ? (
    <div className="mb-2 shrink-0 text-xs text-secondary" data-testid="merge-legend">
      <div className="flex flex-wrap items-center gap-2">
        {names.map((n) => (
          <span key={n} className={`rounded-full px-2 py-0.5 font-medium ${tintOf(n).chip}`}>{kind === 'rows' ? (result?.existing && n === names[0] ? 'Existing rows of' : 'Rows of') : 'Columns of'} {n}</span>
        ))}
      </div>
      <p className="mt-1">{explain}</p>
    </div>
  ) : null;
  return (
    <div className="flex min-h-0 flex-col overflow-hidden px-6 py-5">
      {problems.length > 0 && (result?.sample_rows ?? []).length === 0 ? (
        <div role="alert" data-testid="merge-preview-blocked" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="font-semibold">There is no preview yet: the merge cannot be done like this.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {problems.slice(0, 5).map((e) => <li key={e}>{e}</li>)}
          </ul>
          {problems.length > 5 && <p className="mt-1">… and {problems.length - 5} more.</p>}
        </div>
      ) : result && columns.length > 0 ? (
        <>
          <ImportDataPreviewGrid
            fillHeight
            sourceLabel={result.existing ? `“${result.title}”` : 'the new table'}
            mappings={{}}
            preview={{ columns: previewColumns, rows: previewRows, totalRows: result.row_count }}
            legend={legend}
            columnClassName={columnClassName}
            rowClassName={rowClassName}
          />
        </>
      ) : (
        <p className="text-sm text-secondary">Choose a table to merge with to see the result.</p>
      )}
    </div>
  );
};

/** One place for every note and error */
export const MergeNotes: React.FC<Readonly<{ errors: string[]; warnings: string[]; showDetails: boolean; onToggle: () => void }>> = ({ errors, warnings, showDetails, onToggle }) => {
  if (errors.length === 0 && warnings.length === 0) return null;
  return (
    <div className="shrink-0 border-t px-4 pb-3 pt-3 text-xs">
      {errors.length > 0 ? (
        <p className="truncate text-red-600" role="alert">
          {errors[0]}
          {errors.length > 1 ? ` (and ${errors.length - 1} more)` : ''}
        </p>
      ) : (
        <SplitTableNotice notes={warnings} expanded={showDetails} onToggle={onToggle} />
      )}
    </div>
  );
};

export const MergeDoneScreen: React.FC<Readonly<{ done: MergeOutcome; onClose: () => void; onOpenTable?: (id: string) => void }>> = ({ done, onClose, onOpenTable }) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
      <Table2 className="h-6 w-6" />
    </div>
    <h3 className="text-lg font-semibold text-foreground">Merged</h3>
    <p className="text-sm text-secondary">
      {done.existing ? (
        <>{done.addedRows} {done.addedRows === 1 ? 'row was' : 'rows were'} added to <b>{done.title}</b>, which now has <b>{done.rowCount}</b> {done.rowCount === 1 ? 'row' : 'rows'}.</>
      ) : (
        <>The new table <b>{done.title}</b> has <b>{done.rowCount}</b> {done.rowCount === 1 ? 'row' : 'rows'}.</>
      )}
    </p>
    <div className="mt-2 flex items-center gap-3">
      <button type="button" onClick={onClose} className="rounded-xl border bg-card px-8 py-2 text-gray-700 hover:bg-gray-50">Close</button>
      {onOpenTable && done.id && (
        <button type="button" onClick={() => { onClose(); onOpenTable(done.id); }} className="btn-primary rounded-xl px-8 py-2 font-medium">Open table</button>
      )}
    </div>
  </div>
);
