// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { MergeMatch, MergePreviewResponse, MergeTableInput } from 'serenibase-sdk';
import type { MergeTablesParams } from '../../../../service/clientService';
import type { ExportFieldInfo, ExportFilterCondition } from '../../../../service/baseExportService';
import { isFilterComplete } from '../../../../utils/filterUtils';
import { FILTERABLE_UIDT, optionsOf, toFilterCondition, uidtOf } from './SplitTableModal';

// Pure logic of the Merge Tables dialog (docs/MERGE_TABLES_PLAN.md): which fields can be merged, how the fields of a table
// are mapped to the fields of the base table, and the request sent to the server.

export type MergeKind = 'rows' | 'columns';
export type MergePreview = MergePreviewResponse;

/** "Add as a new column" / "Skip" in a column mapping (the other values are ids of base table fields) */
export const MAP_NEW = 'new';
export const MAP_SKIP = 'skip';
export const INTO_NEW = 'new';

// Fields that depend on other tables are never merged (same rule as Split Table)
export const NOT_MERGED_UIDT = new Set(['links', 'lookup', 'rollup', 'formula']);

export interface MergeColumn {
  id: string;
  title: string;
  uidt: string;
  options: string[];
}

export interface MergeTableInfo {
  id: string;
  title: string;
  /** The fields that can be merged, in table order */
  columns: MergeColumn[];
}

/** What is taken from one table: the rows that match (none = all rows) and the fields (null = all of them) */
export interface TableChoice {
  conditions: ExportFilterCondition[];
  columnIds: string[] | null;
}

export const EMPTY_CHOICE: TableChoice = { conditions: [], columnIds: null };

const TEXT_UIDT = new Set(['text', 'longText']);

/** A field of a table that is not a system field, a link, a lookup, a rollup or a formula, in table order */
export const toMergeColumns = (raw: any[] | undefined): MergeColumn[] =>
  (raw ?? [])
    .filter((c) => !c?.system && !c?.deleted && !NOT_MERGED_UIDT.has(uidtOf(c)))
    .sort((a, b) => Number(a.order_index ?? 0) - Number(b.order_index ?? 0))
    .map((c) => ({ id: String(c.id), title: String(c.title), uidt: uidtOf(c), options: optionsOf(c) }));

/** Can a value of field `from` go into field `to`? The same type, or text into long text and the other way */
export const compatible = (from: string, to: string): boolean =>
  from === to || (TEXT_UIDT.has(from) && TEXT_UIDT.has(to));

export const choiceOf = (choices: Record<string, TableChoice>, id: string): TableChoice => choices[id] ?? EMPTY_CHOICE;

/** The fields of a table that take part: all of them, or the ones picked */
export const includedColumns = (info: MergeTableInfo, choice: TableChoice): MergeColumn[] =>
  choice.columnIds ? info.columns.filter((c) => choice.columnIds?.includes(c.id)) : info.columns;

export const filterFieldsOf = (info: MergeTableInfo): ExportFieldInfo[] =>
  info.columns
    .filter((c) => FILTERABLE_UIDT.has(c.uidt))
    .map((c) => ({ id: c.id, title: c.title, uidt: c.uidt, options: c.options }));

export const completeConditions = (conditions: ExportFilterCondition[]) =>
  conditions.filter((c) => isFilterComplete({ column: c.column, operator: c.operator, value: c.value }));

/**
 * Where each field of an incoming table goes in a rows merge: what the user chose (if it still fits), otherwise the base
 * field with the same name (any case) and a type that fits, otherwise a new field.
 */
export const resolveMap = (incoming: MergeColumn[], base: MergeColumn[], override: Record<string, string> = {}): Record<string, string> => {
  const out: Record<string, string> = {};
  const used = new Set<string>();
  const fits = (inc: MergeColumn, value: string | undefined): value is string => {
    if (value === MAP_NEW || value === MAP_SKIP) return true;
    const target = base.find((b) => b.id === value);
    return Boolean(target && compatible(inc.uidt, target.uidt) && !used.has(target.id));
  };
  for (const inc of incoming) {
    const chosen = override[inc.id];
    if (fits(inc, chosen)) {
      out[inc.id] = chosen;
      if (chosen !== MAP_NEW && chosen !== MAP_SKIP) used.add(chosen);
    }
  }
  for (const inc of incoming) {
    if (out[inc.id]) continue;
    const same = base.find((b) => !used.has(b.id) && b.title.toLowerCase() === inc.title.toLowerCase() && compatible(inc.uidt, b.uidt));
    out[inc.id] = same ? same.id : MAP_NEW;
    if (same) used.add(same.id);
  }
  return out;
};

export interface MergeInput {
  kind: MergeKind;
  /** This table first, then the tables chosen to merge with */
  tables: MergeTableInfo[];
  thisId: string;
  /** INTO_NEW, or the id of the table everything is merged into */
  target: string;
  title: string;
  choices: Record<string, TableChoice>;
  maps: Record<string, Record<string, string>>;
  /** Columns merge: how the rows are put together (default: by position) */
  match: MergeMatch;
  /** Columns merge: all rows of this table (keep), only rows with a partner (drop), or all rows of both (all) */
  unmatched: 'keep' | 'drop' | 'all';
  deleteData: boolean;
}

/** The table that keeps its rows and its fields: the target, or this table when the target is a new table */
export const baseIdOf = (input: Pick<MergeInput, 'target' | 'thisId'>): string => (input.target === INTO_NEW ? input.thisId : input.target);

/** The fields of the base table that the others can go into */
export const baseColumnsOf = (input: MergeInput): MergeColumn[] => {
  const base = input.tables.find((t) => t.id === baseIdOf(input));
  if (!base) return [];
  return input.target === INTO_NEW ? includedColumns(base, choiceOf(input.choices, base.id)) : base.columns;
};

const entryOf = (input: MergeInput, table: MergeTableInfo): MergeTableInput => {
  const baseId = baseIdOf(input);
  const isBase = table.id === baseId;
  const keepsRows = isBase && input.target !== INTO_NEW;
  const choice = choiceOf(input.choices, table.id);
  const entry: MergeTableInput = { table_id: table.id };
  const conds = completeConditions(choice.conditions);
  if (conds.length > 0 && !keepsRows && input.kind === 'rows') entry.filter = { conditions: conds.map(toFilterCondition) };
  if (keepsRows) return entry;

  if (input.kind === 'rows') {
    if (choice.columnIds) entry.column_ids = choice.columnIds;
    if (!isBase) entry.column_map = input.maps[table.id] ?? {};
  } else if (isBase) {
    if (choice.columnIds) entry.column_ids = choice.columnIds;
  } else {
    entry.column_ids = includedColumns(table, choice).map((c) => c.id);
  }
  return entry;
};

export const buildMergeParams = (input: MergeInput): MergeTablesParams => {
  const params: MergeTablesParams = { kind: input.kind, tables: input.tables.map((t) => entryOf(input, t)), delete_data: input.deleteData };
  if (input.kind === 'columns' && input.match.mode === 'column') params.match = { mode: 'column', base_column_id: input.match.base_column_id, column_id: input.match.column_id };
  if (input.target === INTO_NEW) {
    params.new_table_title = input.title.trim();
    if (input.kind === 'columns') params.unmatched = input.unmatched;
  } else {
    params.target_table_id = input.target;
  }
  return params;
};

export const FILTER_VALUE_MISSING = 'A filter has no value. Enter a value or remove it.';

/** What is wrong before the server is asked: nothing to merge with, no name, no field to bring */
export const collectMergeErrors = (input: MergeInput, loading: boolean, previewFailed: string[], preview: MergePreview | null): string[] => {
  const list: string[] = [];
  const baseId = baseIdOf(input);
  const incoming = input.tables.filter((t) => t.id !== baseId);
  if (input.tables.length < 2) list.push('Choose a table to merge with.');
  if (input.target === INTO_NEW && !input.title.trim()) list.push('Enter a name for the new table.');
  if (input.kind === 'rows' && input.tables.some((t) => completeConditions(choiceOf(input.choices, t.id).conditions).length < choiceOf(input.choices, t.id).conditions.length)) {
    list.push(FILTER_VALUE_MISSING);
  }
  if (input.kind === 'columns' && input.match.mode === 'column' && !(input.match.base_column_id && input.match.column_id)) {
    list.push('Choose the two columns that match the rows of the tables.');
  }
  if (input.kind === 'columns' && !loading) {
    for (const t of incoming) {
      if (includedColumns(t, choiceOf(input.choices, t.id)).length === 0) list.push(`Choose at least one column of “${t.title}”.`);
    }
  }
  return [...list, ...previewFailed, ...(preview?.errors ?? [])];
};

/** What the server says is wrong, from an error thrown by the HTTP client */
export const problemsOf = (err: any): string[] => {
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
  return [typeof message === 'string' && message ? message : 'The tables could not be merged.'];
};

// Problems with the new table's name are shown under the name field; everything else in the strip at the bottom
export const isNameProblem = (e: string) => /^(A table with this name|Enter a name for the new table|The name of the new table)/.test(e);

export interface MergeOutcome {
  title: string;
  id: string;
  rowCount: number;
  addedRows: number;
  existing: boolean;
}

export const outcomeOf = (res: any, existing: boolean, title: string): MergeOutcome => {
  const result = res?.data ?? res;
  return {
    title: String(result?.table?.model?.title ?? title.trim()),
    id: String(result?.table?.model?.id ?? ''),
    rowCount: Number(result?.row_count ?? 0),
    addedRows: Number(result?.added_rows ?? 0),
    existing,
  };
};

/** The tables of a base from a response of the server, without the one the dialog was opened on */
export const otherTablesOf = (res: any, thisId: string): Array<{ id: string; title: string }> => {
  const list: any[] = Array.isArray(res) ? res : (res?.data ?? []);
  return list
    .map((t) => t?.model ?? t)
    .filter((m) => m?.id && String(m.id) !== thisId && !m.mm)
    .map((m) => ({ id: String(m.id), title: String(m.title ?? m.name ?? '') }));
};

export const columnsOfResponse = (res: any): any[] => (Array.isArray(res) ? res : (res?.data?.columns ?? res?.data ?? []));
