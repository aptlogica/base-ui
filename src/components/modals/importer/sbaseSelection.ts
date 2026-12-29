// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

import type { SbaseDoc, SbaseField, SbaseTable } from './sbaseFile';
import { validateColumnTitle, validateTableTitle } from './importColumnTitle';
import type { ImportCleanupOptionsState } from './ImportCleanupOptions';
import { SBASE_FIELD_TYPES, hasNoDefault } from './sbaseFieldType';

/**
 * The review of a Sereni Base import: which tables and fields are imported, and under which titles. It follows the rules of
 * the server (ApplySelection in Go): the cases of __tests__/sbase_selection.json are the same as the Go tests'.
 *   - a table left out takes its fields, views, constraints, functions, triggers and rows, the links to it in other tables
 *     (and the other end of those links, and the lookups through them);
 *   - a field left out takes the fields whose meta refers to it, the constraints that use it and the other end of its link;
 *   - a view stays and loses the field; a trigger or function that names something removed is removed.
 * Everything works on keys, never on titles.
 */

/** What the review chose (the settings sent to the server, in full: every table and field of the file) */
export type SbaseSelection = {
  tables: Record<string, { include: boolean; title: string; fields: Record<string, SbaseFieldChoice>; settings: ImportCleanupOptionsState }>;
};

/** The choice for one field: imported or not, its title, the type it is created with (the file's, to start) and its column default */
export type SbaseFieldChoice = { include: boolean; title: string; uidt: string; defaultValue: string };

/** The cleaning switches as the server takes them */
export type SbaseCleanSettings = { remove_duplicate_records: boolean; trim_extra_spaces: boolean; remove_empty_rows: boolean };

/** No cleaning: a Sereni Base file is imported as it is until a switch is turned on */
export const NO_SBASE_CLEANUP: ImportCleanupOptionsState = { removeDuplicateRecords: false, trimExtraSpaces: false, removeEmptyRows: false };

/** What the server takes as the `config` of a Sereni Base import: only what differs from the file */
export type SbaseImportConfig = {
  tables: Record<string, { include?: boolean; title?: string; fields?: Record<string, { include?: boolean; title?: string; uidt?: string; default_value?: string }>; settings?: SbaseCleanSettings }>;
  /** A row with a value that does not fit the new type of a field is skipped (and logged) instead of stopping the import */
  skip_failed_rows?: boolean;
};

const REF = /^@[a-z][a-z0-9_]{0,62}$/;
const ref = (key: string) => `@${key}`;

/** Orders strings by UTF-16 code unit, the same order as the default sort */
const compareCodeUnits = (a: string, b: string): number => {
  if (a < b) return -1;
  return a > b ? 1 : 0;
};

/** A value as the text it is compared as: text as it is, other plain values as String() gives them, nothing as '' */
const keyText = (v: unknown): string => {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v);
  if (Array.isArray(v)) return v.join(',');
  return v === null || v === undefined ? '' : '[object Object]';
};

/** The relation (without its @) a link field belongs to, or '' when the field is not a link of a relation */
const relationOf = (f: SbaseField): string => {
  const rel = typeof f.meta?.relation_id === 'string' ? f.meta.relation_id.replace(/^@/, '') : '';
  return rel && f.uidt === 'links' ? rel : '';
};

/** The link fields of each relation, by relation */
const relationMembers = (tables: SbaseTable[]): Record<string, string[]> => {
  const relations: Record<string, string[]> = {};
  for (const t of tables) {
    for (const f of t.fields) {
      const rel = relationOf(f);
      if (!rel) continue;
      const members = relations[rel] ?? [];
      members.push(f.key);
      relations[rel] = members;
    }
  }
  return relations;
};

/** Every @key in a value (strings and map keys, at any depth) */
export const collectRefs = (value: unknown, out: Set<string> = new Set()): Set<string> => {
  if (typeof value === 'string') {
    if (REF.test(value)) out.add(value);
  } else if (Array.isArray(value)) {
    value.forEach((v) => collectRefs(v, out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      collectRefs(k, out);
      collectRefs(v, out);
    }
  }
  return out;
};

/** The selection that imports the file as it is */
export const initialSelection = (doc: SbaseDoc): SbaseSelection => {
  const tables: SbaseSelection['tables'] = {};
  for (const t of doc.schema.tables) {
    const fields: SbaseSelection['tables'][string]['fields'] = {};
    for (const f of t.fields) if (!f.system) fields[f.key] = { include: true, title: f.title, uidt: f.uidt, defaultValue: '' };
    tables[t.key] = { include: true, title: t.title, fields, settings: NO_SBASE_CLEANUP };
  }
  return { tables };
};

type TableConfig = SbaseImportConfig['tables'][string];
type FieldConfig = NonNullable<TableConfig['fields']>[string];

/** The type a field becomes by a config; it must be one the server creates */
const applyFieldType = (choice: SbaseFieldChoice, field: SbaseField, fc: FieldConfig): void => {
  if (fc.uidt === undefined || fc.uidt.trim() === '' || fc.uidt === field.uidt) return;
  if (!SBASE_FIELD_TYPES.includes(fc.uidt)) throw new Error(`field "${field.title}" cannot become "${fc.uidt}"`);
  choice.uidt = fc.uidt;
};

const applyFieldConfig = (sel: SbaseSelection, table: SbaseTable, tkey: string, fkey: string, fc: FieldConfig): void => {
  const field = table.fields.find((f) => f.key === fkey);
  if (!field) throw new Error(`the settings name field "${fkey}", which is not in table "${tkey}"`);
  if (fc.title !== undefined && !fc.title.trim()) throw new Error(`the title of field ${fkey} cannot be empty`);
  if (fc.include === false && field.system) throw new Error(`field "${field.title}" is a system column`);
  if (field.system) return;
  const choice = sel.tables[tkey].fields[fkey];
  if (fc.include === false) choice.include = false;
  if (fc.title !== undefined) choice.title = fc.title.trim();
  applyFieldType(choice, field, fc);
  if (fc.default_value !== undefined) choice.defaultValue = fc.default_value;
};

const applyTableConfig = (doc: SbaseDoc, sel: SbaseSelection, tkey: string, tc: TableConfig): void => {
  const table = doc.schema.tables.find((t) => t.key === tkey);
  if (!table) throw new Error(`the settings name table "${tkey}", which is not in the file`);
  if (tc.title !== undefined && !tc.title.trim()) throw new Error(`the title of table ${tkey} cannot be empty`);
  if (tc.title !== undefined) sel.tables[tkey].title = tc.title.trim();
  if (tc.settings) sel.tables[tkey].settings = { removeDuplicateRecords: tc.settings.remove_duplicate_records, trimExtraSpaces: tc.settings.trim_extra_spaces, removeEmptyRows: tc.settings.remove_empty_rows };
  for (const [fkey, fc] of Object.entries(tc.fields ?? {})) applyFieldConfig(sel, table, tkey, fkey, fc);
};

/** The selection of a config (what the server takes): used to check the rules against the cases shared with the server */
export const selectionFromConfig = (doc: SbaseDoc, config: SbaseImportConfig): SbaseSelection => {
  const sel = initialSelection(doc);
  for (const [tkey, tc] of Object.entries(config.tables ?? {})) applyTableConfig(doc, sel, tkey, tc);
  return sel;
};

type FieldChange = { include?: boolean; title?: string; uidt?: string; default_value?: string };

/** What a field changes from the file: nothing leaves the change empty */
const fieldChange = (fc: SbaseFieldChoice, f: SbaseField): FieldChange => {
  const change: FieldChange = {};
  if (!fc.include) {
    change.include = false;
    return change;
  }
  if (fc.title.trim() !== f.title) change.title = fc.title.trim();
  if (fc.uidt !== f.uidt) change.uidt = fc.uidt;
  if (fc.defaultValue !== '' && !hasNoDefault(fc.uidt)) change.default_value = fc.defaultValue;
  return change;
};

/** What a table changes from the file: nothing leaves the entry empty */
const tableEntry = (t: SbaseTable, choice: SbaseSelection['tables'][string]): TableConfig => {
  const entry: TableConfig = {};
  if (choice.title.trim() !== t.title) entry.title = choice.title.trim();
  const fields: NonNullable<TableConfig['fields']> = {};
  for (const f of t.fields) {
    const fc = choice.fields[f.key];
    if (!fc) continue;
    const change = fieldChange(fc, f);
    if (Object.keys(change).length > 0) fields[f.key] = change;
  }
  if (Object.keys(fields).length > 0) entry.fields = fields;
  const clean = choice.settings;
  if (clean.removeDuplicateRecords || clean.trimExtraSpaces || clean.removeEmptyRows) {
    entry.settings = { remove_duplicate_records: clean.removeDuplicateRecords, trim_extra_spaces: clean.trimExtraSpaces, remove_empty_rows: clean.removeEmptyRows };
  }
  return entry;
};

/** The settings to send: only the tables and fields the user left out or renamed; null when the file is imported as it is */
export const selectionToConfig = (doc: SbaseDoc, sel: SbaseSelection): SbaseImportConfig | null => {
  const tables: SbaseImportConfig['tables'] = {};
  for (const t of doc.schema.tables) {
    const choice = sel.tables[t.key];
    if (!choice) continue;
    const entry = tableEntry(t, choice);
    if (Object.keys(entry).length > 0) tables[t.key] = entry;
  }
  if (Object.keys(tables).length === 0) return null;
  // the switch matters only when a type changed (the only way a value can fail to fit)
  const typeChanged = Object.values(tables).some((t) => Object.values(t.fields ?? {}).some((f) => f.uidt !== undefined));
  return typeChanged ? { tables, skip_failed_rows: true } : { tables };
};

/** The table of each field and the meta of each field */
const indexFieldMeta = (doc: SbaseDoc): { fieldTable: Record<string, string>; metaOf: Record<string, Record<string, unknown> | undefined> } => {
  const fieldTable: Record<string, string> = {};
  const metaOf: Record<string, Record<string, unknown> | undefined> = {};
  for (const t of doc.schema.tables) {
    for (const f of t.fields) {
      fieldTable[f.key] = t.key;
      metaOf[f.key] = f.meta;
    }
  }
  return { fieldTable, metaOf };
};

/** Adds what the refs of a meta need to the queue: a field, or the link fields of a relation */
const queueNeeded = (queue: string[], refs: Iterable<string>, fieldTable: Record<string, string>, relations: Record<string, string[]>): void => {
  for (const r of refs) {
    const ref = r.slice(1);
    if (ref in fieldTable) queue.push(ref);
    else if (relations[ref]) queue.push(...relations[ref]);
  }
};

/**
 * Ticks a field that is not imported, and everything it needs, so the choice works both ways: ticking a lookup brings back the
 * link and the field it reads, and ticking one end of a link brings back the other end. It follows the @keys of the meta (a
 * field, or a relation, which is the link fields that have it) and goes on until nothing more is needed. The selection is changed.
 */
export const includeSbaseField = (doc: SbaseDoc, sel: SbaseSelection, fieldKey: string): void => {
  const relations = relationMembers(doc.schema.tables);
  const { fieldTable, metaOf } = indexFieldMeta(doc);
  const queue = [fieldKey];
  const done = new Set<string>();
  while (queue.length > 0) {
    const key = queue.pop()!;
    if (done.has(key)) continue;
    done.add(key);
    const table = fieldTable[key];
    const choice = table ? sel.tables[table]?.fields[key] : undefined;
    if (choice) choice.include = true;
    queueNeeded(queue, collectRefs(metaOf[key]), fieldTable, relations);
  }
};

/** What the selection comes to */
export type ResolvedSelection = {
  tableIncluded: Record<string, boolean>;
  /** By field key; a system field follows its table */
  fieldIncluded: Record<string, boolean>;
  /** What the list of columns shows as ticked: the same as fieldIncluded, but for a table that is left out because its primary key column was unticked it is what the user ticked, so the key can be ticked again */
  fieldShown: Record<string, boolean>;
  /** Why a field that was not unchecked is not imported: it uses something that is not */
  reasons: Record<string, string>;
  /** The meta of each view of a table that is imported, without the fields that are not imported */
  viewMeta: Record<string, Record<string, unknown> | undefined>;
  counts: { tables: number; fields: number; views: number; constraints: number; functions: number; triggers: number };
  /** What goes because of something else: fields, views, constraints, functions and triggers */
  notes: string[];
  /** What makes the import impossible (it blocks Import Base): a table with no field left, a title that cannot be used */
  problems: string[];
};

const VIEW_LISTS: Record<string, string> = { filters: 'column', sorts: 'column', groups: 'column', groupBy: 'column', fieldConfig: 'id' };

/** The meta of a view without what names a field that is removed; changed says whether something was left out */
export const cleanViewMeta = (meta: Record<string, unknown> | undefined, removed: ReadonlySet<string>): { meta: Record<string, unknown> | undefined; changed: boolean } => {
  if (!meta || removed.size === 0) return { meta, changed: false };
  const out: Record<string, unknown> = {};
  let changed = false;
  for (const [k, v] of Object.entries(meta)) {
    const itemKey = VIEW_LISTS[k];
    if (itemKey && Array.isArray(v)) {
      const kept = v.filter((item) => !(item && typeof item === 'object' && removed.has(keyText((item as Record<string, unknown>)[itemKey]))));
      if (kept.length !== v.length) changed = true;
      out[k] = kept;
    } else if (typeof v === 'string' && removed.has(v)) {
      changed = true;
    } else {
      out[k] = v;
    }
  }
  return { meta: out, changed };
};

/** The entries of a view's meta that only lay columns out: a column that is not imported is left out of them and the view stays */
const LAYOUT_KEYS = new Set(['fieldConfig', 'columnWidths', 'hidden']);

/** The title of the first column that is not imported and that the view works from, or '' when there is none */
const viewUses = (meta: Record<string, unknown> | undefined, removed: ReadonlySet<string>, isField: (key: string) => boolean, titles: Record<string, string>): string => {
  if (!meta) return '';
  const gone: string[] = [];
  for (const [k, v] of Object.entries(meta)) {
    if (LAYOUT_KEYS.has(k)) continue;
    for (const r of collectRefs(v)) if (removed.has(r) && isField(r.slice(1))) gone.push(titles[r.slice(1)]);
  }
  return [...gone].sort(compareCodeUnits)[0] ?? '';
};

const mentions = (sql: string | undefined, keys: Iterable<string>): boolean => {
  if (!sql) return false;
  for (const k of keys) if (sql.includes(`{${k}}`)) return true;
  return false;
};

type ResolveCtx = {
  tables: SbaseTable[];
  sel: SbaseSelection;
  /** "@key" of every table, field, relation and function that is not imported */
  removed: Set<string>;
  reasons: Record<string, string>;
  order: string[];
  titles: Record<string, string>;
  tableOf: Record<string, string>;
  relations: Record<string, string[]>;
};

const isFieldKey = (ctx: ResolveCtx, key: string): boolean => key in ctx.tableOf;

const removeKey = (ctx: ResolveCtx, key: string, because: string): boolean => {
  if (ctx.removed.has(ref(key))) return false;
  ctx.removed.add(ref(key));
  if (because) { ctx.reasons[key] = because; ctx.order.push(key); }
  return true;
};

const describeRef = (ctx: ResolveCtx, r: string, from = ''): string => {
  const { titles, tableOf, relations, removed } = ctx;
  const key = r.slice(1);
  if (key in titles) return `${isFieldKey(ctx, key) ? 'the column' : 'the table'} "${titles[key]}"`;
  // a relation is named by the column of the linked table that goes with it
  const end = (relations[key] ?? []).find((m) => removed.has(ref(m)) && m !== from);
  if (end) return `the linked column "${titles[end]}" in table "${titles[tableOf[end]]}"`;
  return 'the column it is linked to';
};

const userUnchecked = (sel: SbaseSelection, tableKey: string, fieldKey: string): boolean => {
  const c = sel.tables[tableKey]?.fields[fieldKey];
  return !!c && !c.include;
};

/** What the user unchecked */
const removeUnchecked = (ctx: ResolveCtx): void => {
  for (const t of ctx.tables) {
    const choice = ctx.sel.tables[t.key];
    for (const f of t.fields) if (!f.system && choice?.fields[f.key] && !choice.fields[f.key].include) removeKey(ctx, f.key, '');
  }
};

/** A table whose primary key has a column that was unchecked cannot be made: the table is not imported, as if it was left out */
const removeTablesWithLostKey = (ctx: ResolveCtx): Array<{ table: string; column: string }> => {
  const lostKeys: Array<{ table: string; column: string }> = [];
  for (const t of ctx.tables) {
    const lost = (t.primary_key ?? []).find((k) => ctx.removed.has(ref(k)));
    if (!lost) continue;
    lostKeys.push({ table: t.key, column: lost });
    removeKey(ctx, t.key, `its primary key column "${ctx.titles[lost]}" is not being imported`);
    for (const f of t.fields) removeKey(ctx, f.key, '');
  }
  return lostKeys;
};

/** A relation goes when one of its link fields is removed; says whether one was added */
const removeBrokenRelations = (ctx: ResolveCtx): boolean => {
  let changed = false;
  for (const [rel, members] of Object.entries(ctx.relations)) {
    if (!ctx.removed.has(ref(rel)) && members.some((m) => ctx.removed.has(ref(m)))) { ctx.removed.add(ref(rel)); changed = true; }
  }
  return changed;
};

/** The first thing a field refers to that is removed (a table or field says more than a relation, so it is named first) */
const firstGoneRef = (ctx: ResolveCtx, f: SbaseField): string | undefined => {
  const goneRefs = [...collectRefs(f.meta)].filter((r) => ctx.removed.has(r)).sort(compareCodeUnits);
  return goneRefs.find((r) => r.slice(1) in ctx.titles) ?? goneRefs[0];
};

/** A field that refers to something removed goes too; says whether one was removed */
const removeDependentFields = (ctx: ResolveCtx): boolean => {
  let changed = false;
  for (const t of ctx.tables) {
    if (ctx.removed.has(ref(t.key))) continue;
    for (const f of t.fields) {
      if (f.system || ctx.removed.has(ref(f.key))) continue;
      const gone = firstGoneRef(ctx, f);
      if (gone && removeKey(ctx, f.key, `it depends on ${describeRef(ctx, gone, f.key)}, which is not being imported`)) changed = true;
    }
  }
  return changed;
};

/** What refers to something removed, until nothing more goes */
const propagateRemovals = (ctx: ResolveCtx): void => {
  for (let changed = true; changed; ) {
    changed = removeBrokenRelations(ctx);
    if (removeDependentFields(ctx)) changed = true;
  }
};

/** The functions of one table that go now; says whether one did */
const removeFunctionsOf = (ctx: ResolveCtx, t: SbaseTable, removedFunctions: Set<string>, notes: string[]): boolean => {
  let changed = false;
  for (const fn of t.functions ?? []) {
    if (removedFunctions.has(fn.key)) continue;
    if (ctx.removed.has(ref(t.key)) || mentions(fn.context, plainKeys(ctx))) {
      removedFunctions.add(fn.key);
      ctx.removed.add(ref(fn.key));
      if (!ctx.removed.has(ref(t.key))) notes.push(`The function "${fn.title}" in table "${t.title}" will not be imported because it uses a table or column that is not being imported.`);
      changed = true;
    }
  }
  return changed;
};

/** The functions that use something removed (and the functions of removed tables) go, and the triggers that use them */
const removeUnusableFunctions = (ctx: ResolveCtx, notes: string[]): Set<string> => {
  const removedFunctions = new Set<string>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const t of ctx.tables) {
      if (removeFunctionsOf(ctx, t, removedFunctions, notes)) changed = true;
    }
  }
  return removedFunctions;
};

const plainKeys = (ctx: ResolveCtx): string[] => [...ctx.removed].map((r) => r.slice(1));

const LINKED_NOTE_TYPES = new Set(['links', 'lookup', 'rollup', 'formula', 'attachment']);

/** A link, lookup or formula the user left out: say it, because the other end and what reads it go with it */
const noteLeftOutColumns = (ctx: ResolveCtx, t: SbaseTable, fieldIncluded: Record<string, boolean>, notes: string[]): void => {
  for (const f of t.fields) {
    if (f.system || fieldIncluded[f.key] || ctx.reasons[f.key] || !LINKED_NOTE_TYPES.has(f.uidt)) continue;
    notes.push(`The ${f.uidt === 'links' ? 'link' : f.uidt} column "${f.title}" in table "${t.title}" is unchecked and will not be imported.`);
  }
};

/** The problems of the titles of the fields that stay in a table; returns how many stay */
const checkTableFields = (t: SbaseTable, choice: SbaseSelection['tables'][string] | undefined, title: string, fieldIncluded: Record<string, boolean>, problems: string[]): number => {
  const left = t.fields.filter((f) => !f.system && fieldIncluded[f.key]);
  if (left.length === 0) problems.push(`Table "${title}" has no field left: include a field or leave the table out.`);
  const seen = new Set<string>();
  for (const f of left) {
    const ftitle = (choice?.fields[f.key]?.title ?? f.title).trim();
    const fProblem = validateColumnTitle(ftitle);
    if (fProblem) problems.push(`Field "${f.title}" of table "${title}": ${fProblem.toLowerCase()}`);
    const lower = ftitle.toLowerCase();
    if (seen.has(lower)) problems.push(`Table "${title}" has two fields called "${ftitle}": rename one.`);
    seen.add(lower);
  }
  return left.length;
};

type ResolveOut = {
  viewMeta: ResolvedSelection['viewMeta'];
  counts: ResolvedSelection['counts'];
  notes: string[];
};

/** The views of a table that stay (counted, with the meta they keep); the ones that work from a removed column go */
const resolveViews = (ctx: ResolveCtx, t: SbaseTable, out: ResolveOut): void => {
  const isField = (key: string) => isFieldKey(ctx, key);
  for (const v of t.views ?? []) {
    // a view that works from a column that is not imported (a filter, sort or group on it, the column a kanban stacks by, ...) is not imported either
    const used = viewUses(v.meta, ctx.removed, isField, ctx.titles);
    if (used) {
      out.notes.push(`The view "${v.title}" in table "${t.title}" will not be imported because it uses the column "${used}", which is not being imported.`);
      continue;
    }
    const cleaned = cleanViewMeta(v.meta, ctx.removed);
    out.viewMeta[v.key] = cleaned.meta;
    out.counts.views += 1;
    if (cleaned.changed) out.notes.push(`The view "${v.title}" in table "${t.title}" will be imported without the columns that are not being imported.`);
  }
};

/** The constraints, functions and triggers of a table that stay are counted; the others get a note */
const resolveRules = (ctx: ResolveCtx, t: SbaseTable, removedFunctions: Set<string>, out: ResolveOut): void => {
  const keys = plainKeys(ctx);
  for (const c of t.constraints ?? []) {
    const gone = mentions(c.condition, keys) || (c.field_keys ?? []).some((k) => ctx.removed.has(ref(k)));
    if (gone) out.notes.push(`The constraint "${c.title}" in table "${t.title}" will not be imported because it uses a column that is not being imported.`);
    else out.counts.constraints += 1;
  }
  out.counts.functions += (t.functions ?? []).filter((fn) => !removedFunctions.has(fn.key)).length;
  for (const tr of t.triggers ?? []) {
    if (mentions(tr.context, plainKeys(ctx))) out.notes.push(`The trigger "${tr.title}" in table "${t.title}" will not be imported because it uses a table, column or function that is not being imported.`);
    else out.counts.triggers += 1;
  }
};

/** The problems of the tables that are imported and have the same title */
const duplicateTableProblems = (ctx: ResolveCtx, tableIncluded: Record<string, boolean>): string[] => {
  const tableTitles = new Map<string, number>();
  for (const t of ctx.tables) {
    if (!tableIncluded[t.key]) continue;
    const lower = (ctx.sel.tables[t.key]?.title ?? t.title).trim().toLowerCase();
    tableTitles.set(lower, (tableTitles.get(lower) ?? 0) + 1);
  }
  const problems: string[] = [];
  for (const [title, n] of tableTitles) if (n > 1) problems.push(`Two tables are called "${title}": rename one.`);
  return problems;
};

/** What the list of columns shows as ticked for the fields of a table */
const markFieldsShown = (ctx: ResolveCtx, t: SbaseTable, lostKeys: { table: string }[], fieldIncluded: Record<string, boolean>, fieldShown: Record<string, boolean>): void => {
  const lostKey = lostKeys.some((l) => l.table === t.key);
  for (const f of t.fields) fieldShown[f.key] = lostKey ? !f.system && !userUnchecked(ctx.sel, t.key, f.key) : fieldIncluded[f.key];
};

/** The problems of the title of a table that is imported and of its fields; returns how many fields stay */
const checkTableTitles = (ctx: ResolveCtx, t: SbaseTable, fieldIncluded: Record<string, boolean>, problems: string[]): number => {
  const choice = ctx.sel.tables[t.key];
  const title = (choice?.title ?? t.title).trim();
  const tableProblem = validateTableTitle(title);
  if (tableProblem) problems.push(`Table "${t.title}": ${tableProblem.toLowerCase()}`);
  return checkTableFields(t, choice, title, fieldIncluded, problems);
};

/** Works out what the selection comes to, by the rules above */
export const resolveSelection = (doc: SbaseDoc, sel: SbaseSelection): ResolvedSelection => {
  const tables = doc.schema.tables;
  const titles: Record<string, string> = {};
  const tableOf: Record<string, string> = {};
  for (const t of tables) {
    titles[t.key] = t.title;
    for (const f of t.fields) { titles[f.key] = f.title; tableOf[f.key] = t.key; }
  }
  const ctx: ResolveCtx = { tables, sel, removed: new Set<string>(), reasons: {}, order: [], titles, tableOf, relations: relationMembers(tables) };

  removeUnchecked(ctx);
  const lostKeys = removeTablesWithLostKey(ctx);
  propagateRemovals(ctx);

  const notes: string[] = [];
  const problems: string[] = [];
  const tableIncluded: Record<string, boolean> = {};
  const fieldIncluded: Record<string, boolean> = {};
  const fieldShown: Record<string, boolean> = {};
  for (const { table, column } of lostKeys) notes.push(`The table "${titles[table]}" will not be imported because its primary key column "${titles[column]}" is not being imported. Tick the column again to import the table.`);
  const counts = { tables: 0, fields: 0, views: 0, constraints: 0, functions: 0, triggers: 0 };
  const removedFunctions = removeUnusableFunctions(ctx, notes);

  const viewMeta: ResolvedSelection['viewMeta'] = {};
  const out: ResolveOut = { viewMeta, counts, notes };
  for (const t of tables) {
    const included = !ctx.removed.has(ref(t.key));
    tableIncluded[t.key] = included;
    for (const f of t.fields) fieldIncluded[f.key] = included && !ctx.removed.has(ref(f.key));
    markFieldsShown(ctx, t, lostKeys, fieldIncluded, fieldShown);
    if (!included) continue;
    noteLeftOutColumns(ctx, t, fieldIncluded, notes);
    counts.tables += 1;
    counts.fields += checkTableTitles(ctx, t, fieldIncluded, problems);
    resolveViews(ctx, t, out);
    resolveRules(ctx, t, removedFunctions, out);
  }
  if (counts.tables === 0) problems.push('No table is left: include at least one table.');
  problems.push(...duplicateTableProblems(ctx, tableIncluded));

  const fieldNotes = ctx.order
    .filter((k) => isFieldKey(ctx, k))
    .map((k) => `The column "${titles[k]}" in table "${titles[tableOf[k]]}" will not be imported because ${ctx.reasons[k]}.`);
  return { tableIncluded, fieldIncluded, fieldShown, reasons: ctx.reasons, viewMeta, counts, notes: [...fieldNotes, ...notes], problems };
};
