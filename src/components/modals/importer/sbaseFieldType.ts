// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

import { ALLOWED_IMPORT_FIELD_TYPES } from './importFieldConfig';
import type { SbaseDoc, SbaseField, SbaseTable } from './sbaseFile';
import { collectRefs, type ResolvedSelection, type SbaseSelection } from './sbaseSelection';

/**
 * The type of a field can be changed in the review of a Sereni Base import. These are the same rules as the server's
 * (field_convert.go, selection_types.go): the cases of __tests__/sbase_field_types.json are run by both.
 *   - a field may become any of the types the other reviews offer, or keep the type of the file (which is always the first choice);
 *   - a link that changes takes its other end, and the lookups made through it, as text; nothing is removed;
 *   - a value of the file is written for the new type; one that does not fit is told before the import starts, and the import
 *     skips its row (switch "skip failed rows" on) or stops.
 */

/** The text that joins what a cell held several of (the rows of a link, the files of an attachment) */
const SEPARATOR = ', ';

/** The types a field may become (the same as the other reviews) */
export const SBASE_FIELD_TYPES: readonly string[] = ALLOWED_IMPORT_FIELD_TYPES;

/** The types the dropdown of a field offers: the type of the file first, then the others */
export const fieldTypeChoices = (fileType: string): string[] => [fileType, ...SBASE_FIELD_TYPES.filter((t) => t !== fileType)];

/** A type that has no default value of a column (it is not a plain value) */
export const hasNoDefault = (uidt: string): boolean => ['links', 'lookup', 'rollup', 'formula', 'attachment'].includes(uidt);

const isTextType = (uidt: string) => uidt === 'text' || uidt === 'longText';

/** The name of a type in a message */
export const typeLabel = (uidt: string): string => {
  switch (uidt) {
    case 'text': return 'Single line text';
    case 'longText': return 'Long text';
    case 'phoneNumber': return 'Phone number';
    case 'boolean': return 'Checkbox';
    case 'url': return 'URL';
    case 'json': return 'JSON';
    case 'datetime': return 'Date time';
    default: return uidt ? uidt.charAt(0).toUpperCase() + uidt.slice(1).replace(/([a-z])([A-Z])/g, '$1 $2') : '';
  }
};

/** The text of a value */
export const cellAsText = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(cellAsText).filter(Boolean).join(SEPARATOR);
  return JSON.stringify(v);
};

/** A value as the text it is compared as: text as it is, other plain values as String() gives them, nothing as '' */
const keyText = (v: unknown): string => {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v);
  if (Array.isArray(v)) return v.join(',');
  return v === null || v === undefined ? '' : '[object Object]';
};

const asNumber = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const text = v.replace(/,/g, '').trim();
    if (text === '') return null;
    const n = Number(text);
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

/** The dates and times a cell may hold; the same layouts as the server (transfer/datetext) */
const pad = (n: number, len = 2) => String(n).padStart(len, '0');
const validDay = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
/** A date as YYYY-MM-DD (day first when written with a day and a month), or null */
const readDate = (text: string): string | null => {
  const s = text.trim();
  let m = /^(\d{4})([-/])(\d{2})\2(\d{2})$/.exec(s);
  if (m) return validDay(+m[1], +m[3], +m[4]) ? `${m[1]}-${m[3]}-${m[4]}` : null;
  m = /^(\d{2})([-/])(\d{2})\2(\d{4})$/.exec(s);
  if (m) return validDay(+m[4], +m[3], +m[1]) ? `${m[4]}-${m[3]}-${m[1]}` : null;
  const dt = readDateTimeParts(s);
  return dt ? dt.date : null;
};
const ISO_HEAD = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(.*)$/;
const ISO_SECONDS = /^(?::(\d{2})(?:\.\d+)?)?/;
const ISO_ZONE = /^(Z|[+-]\d{2}:?\d{2})?$/;
/** What follows the minutes of an ISO time: optional seconds (with a fraction), then an optional zone */
const isoTail = (rest: string): { second: string | undefined; zone: string | undefined } | null => {
  const seconds = ISO_SECONDS.exec(rest);
  const zone = seconds ? ISO_ZONE.exec(rest.slice(seconds[0].length)) : null;
  return seconds && zone ? { second: seconds[1], zone: zone[1] } : null;
};
/** A date and a time written as an ISO date and time, with or without a zone */
const readDateTimeParts = (s: string): { date: string; time: string; zone: string } | null => {
  const head = ISO_HEAD.exec(s);
  const tail = head ? isoTail(head[6]) : null;
  if (!head || !tail) return null;
  const [, year, month, day, hour, minute] = head;
  const { second, zone } = tail;
  if (!validDay(+year, +month, +day) || +hour > 23 || +minute > 59 || (second !== undefined && +second > 59)) return null;
  return { date: `${year}-${month}-${day}`, time: `${hour}:${minute}:${second ?? '00'}`, zone: zone ?? '' };
};
/** The zone of a date and time as RFC 3339 writes it (no zone is UTC, +0530 is +05:30) */
const zoneSuffix = (zone: string): string => {
  if (zone === '') return 'Z';
  return zone.length === 5 ? `${zone.slice(0, 3)}:${zone.slice(3)}` : zone;
};
/** A date and time as UTC in RFC 3339 form (no zone is UTC); a date alone is midnight */
const readDateTime = (text: string): string | null => {
  const s = text.trim();
  const p = readDateTimeParts(s);
  if (p) {
    const t = new Date(`${p.date}T${p.time}${zoneSuffix(p.zone)}`);
    return Number.isNaN(t.getTime()) ? null : t.toISOString().slice(0, 19) + 'Z';
  }
  const d = readDate(s);
  return d ? `${d}T00:00:00Z` : null;
};
/** A time of day as HH:MM:SS, or null */
const readTime = (text: string): string | null => {
  const s = text.trim();
  let m = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(s);
  if (m) return +m[1] > 23 || +m[2] > 59 || (m[3] !== undefined && +m[3] > 59) ? null : `${pad(+m[1])}:${m[2]}:${m[3] ?? '00'}`;
  m = /^(\d{1,2}):(\d{2})(?::(\d{2}))? ?(AM|PM)$/i.exec(s);
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] > 59 || (m[3] !== undefined && +m[3] > 59)) return null;
  const hour = (+m[1] % 12) + (m[4].toUpperCase() === 'PM' ? 12 : 0);
  return `${pad(hour)}:${m[2]}:${m[3] ?? '00'}`;
};

/** An address with one @, text before it, and a dot inside the part after it (none of it with a space) */
const isEmail = (text: string): boolean => {
  const parts = text.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || /\s/.test(local) || /\s/.test(domain)) return false;
  const dot = domain.indexOf('.', 1);
  return dot !== -1 && dot < domain.length - 1;
};
const PHONE = /^[0-9+\-().\s]{3,}$/;

export type ConvertResult = { ok: true; value: unknown } | { ok: false; error: string };

const okResult = (value: unknown): ConvertResult => ({ ok: true, value });
const badResult = (error: string): ConvertResult => ({ ok: false, error });

const convertWhole = (to: string, v: unknown, shown: string): ConvertResult => {
  const n = asNumber(v);
  if (n === null || !Number.isInteger(n)) return badResult(`the value "${shown}" cannot be read as ${typeLabel(to)}`);
  if (to === 'year' && (n < 1 || n > 9999)) return badResult(`the value "${shown}" is not a year`);
  if (to === 'rating' && (n < 0 || n > 5)) return badResult(`the value "${shown}" is not a rating from 0 to 5`);
  return okResult(n);
};

const convertDecimal = (to: string, v: unknown, shown: string): ConvertResult => {
  const n = asNumber(v);
  return n === null ? badResult(`the value "${shown}" cannot be read as ${typeLabel(to)}`) : okResult(n);
};

const convertBoolean = (v: unknown, shown: string): ConvertResult => {
  if (typeof v === 'boolean') return okResult(v);
  if (typeof v === 'string') {
    const t = v.trim().toLowerCase();
    if (['true', 'yes', 'y', '1'].includes(t)) return okResult(true);
    if (['false', 'no', 'n', '0'].includes(t)) return okResult(false);
  } else {
    const n = asNumber(v);
    if (n === 0 || n === 1) return okResult(n === 1);
  }
  return badResult(`the value "${shown}" cannot be read as Checkbox`);
};

const isValidContact = (to: string, text: string): boolean => {
  if (to === 'email') return isEmail(text);
  if (to === 'phoneNumber') return PHONE.test(text);
  return text !== '' && !/\s/.test(text);
};

const convertContact = (to: string, shown: string): ConvertResult => {
  const text = shown.trim();
  return isValidContact(to, text) ? okResult(text) : badResult(`the value "${shown}" is not a valid ${typeLabel(to)}`);
};

const temporalReader = (to: string): ((text: string) => string | null) => {
  if (to === 'date') return readDate;
  return to === 'datetime' ? readDateTime : readTime;
};

const convertTemporal = (to: string, v: unknown, shown: string): ConvertResult => {
  const out = typeof v === 'string' ? temporalReader(to)(v) : null;
  return out === null ? badResult(`the value "${shown}" cannot be read as ${typeLabel(to)}`) : okResult(out);
};

const convertJson = (v: unknown): ConvertResult => {
  if (typeof v !== 'string') return okResult(v);
  try { return okResult(JSON.parse(v)); } catch { return badResult(`the value "${v}" is not valid JSON`); }
};

/** Writes a value for the type a field is given; a value that does not fit says why. An empty value stays empty. */
export const convertCell = (to: string, v: unknown): ConvertResult => {
  if (v === null || v === undefined) return okResult(null);
  if (typeof v === 'string' && v.trim() === '' && !isTextType(to)) return okResult(null);
  const shown = cellAsText(v);
  switch (to) {
    case 'text':
    case 'longText':
      return okResult(shown);
    case 'number':
    case 'year':
    case 'rating':
      return convertWhole(to, v, shown);
    case 'decimal':
    case 'currency':
    case 'percent':
      return convertDecimal(to, v, shown);
    case 'boolean':
      return convertBoolean(v, shown);
    case 'email':
    case 'phoneNumber':
    case 'url':
      return convertContact(to, shown);
    case 'date':
    case 'datetime':
    case 'time':
      return convertTemporal(to, v, shown);
    case 'json':
      return convertJson(v);
    default:
      return okResult(v);
  }
};

/** The fields that change type: the ones the review changed, and what depends on them */
export type TypeChanges = {
  /** field key -> the type it is created with */
  newType: Record<string, string>;
  /** What is told before the import: every change, and what it does to the rest */
  notes: string[];
};

const relationOf = (f: SbaseField): string => (typeof f.meta?.relation_id === 'string' ? f.meta.relation_id.replace(/^@/, '') : '');
const refKey = (r: string) => r.replace(/^@/, '');
const mentionsAny = (sql: string | undefined, keys: string[]) => !!sql && keys.some((k) => sql.includes(`{${k}}`));

/**
 * The types whose values read the same, so a change inside a family keeps what was built on the field (a view that filters on
 * it): the numbers, and the texts. Any other change may break it. The same families as the server (typeFamilies).
 */
const TYPE_FAMILIES: Record<string, string> = {
  number: 'numbers', decimal: 'numbers', currency: 'numbers', percent: 'numbers',
  text: 'texts', longText: 'texts',
};
export const sameTypeFamily = (from: string, to: string): boolean => !!TYPE_FAMILIES[from] && TYPE_FAMILIES[from] === TYPE_FAMILIES[to];

/** The entries of a view's meta that only lay columns out; they cannot break (the same as the server's layoutKeys) */
const VIEW_LAYOUT_KEYS = new Set(['fieldConfig', 'columnWidths', 'hidden']);

type TypeCtx = {
  resolved: ResolvedSelection;
  newType: Record<string, string>;
  notes: string[];
  fields: Record<string, SbaseField>;
  tableOf: Record<string, string>;
  tableTitle: Record<string, string>;
  relations: Record<string, string[]>;
};

const noteColumn = (ctx: TypeCtx, f: SbaseField, text: string): void => {
  ctx.notes.push(`The column "${f.title}" in table "${ctx.tableTitle[ctx.tableOf[f.key]]}" ${text}`);
};

/** The fields, the table of each, the titles of the tables and the link fields of each relation */
const indexTypeFields = (doc: SbaseDoc, sel: SbaseSelection): Pick<TypeCtx, 'fields' | 'tableOf' | 'tableTitle' | 'relations'> => {
  const fields: Record<string, SbaseField> = {};
  const tableOf: Record<string, string> = {};
  const tableTitle: Record<string, string> = {};
  const relations: Record<string, string[]> = {};
  for (const t of doc.schema.tables) {
    tableTitle[t.key] = (sel.tables[t.key]?.title ?? t.title);
    for (const f of t.fields) {
      fields[f.key] = f; tableOf[f.key] = t.key;
      const rel = relationOf(f);
      if (!rel || f.uidt !== 'links') continue;
      const members = relations[rel] ?? [];
      members.push(f.key);
      relations[rel] = members;
    }
  }
  return { fields, tableOf, tableTitle, relations };
};

/** The fields the review gave another type */
const planExplicitTypes = (doc: SbaseDoc, sel: SbaseSelection, resolved: ResolvedSelection, newType: Record<string, string>): void => {
  for (const t of doc.schema.tables) {
    if (!resolved.tableIncluded[t.key]) continue;
    for (const f of t.fields) {
      if (f.system || !resolved.fieldIncluded[f.key]) continue;
      const want = sel.tables[t.key]?.fields[f.key]?.uidt;
      if (want && want !== f.uidt) newType[f.key] = want;
    }
  }
};

/** A link, lookup or rollup that follows a field that changed type becomes text; says whether it did */
const followType = (ctx: TypeCtx, f: SbaseField): boolean => {
  const { newType, relations } = ctx;
  if (f.uidt === 'links') {
    const other = (relations[relationOf(f)] ?? []).find((m) => m !== f.key && m in newType);
    if (!other) return false;
    newType[f.key] = 'longText';
    noteColumn(ctx, f, `will become text because the other end of the link, "${ctx.fields[other].title}", changed type.`);
    return true;
  }
  if (f.uidt === 'lookup' || f.uidt === 'rollup') {
    const through = [...collectRefs(f.meta)].some((r) => refKey(r) in newType || (relations[refKey(r)] ?? []).some((m) => m in newType));
    if (!through) return false;
    newType[f.key] = 'longText';
    noteColumn(ctx, f, 'will become text because it reads through a link or column whose type changed.');
    return true;
  }
  return false;
};

/** One pass over the included fields that have not changed type yet; says whether one followed a change */
const propagatePass = (doc: SbaseDoc, ctx: TypeCtx): boolean => {
  let changed = false;
  for (const t of doc.schema.tables) {
    if (!ctx.resolved.tableIncluded[t.key]) continue;
    for (const f of t.fields) {
      if (f.system || !ctx.resolved.fieldIncluded[f.key] || f.key in ctx.newType) continue;
      if (followType(ctx, f)) changed = true;
    }
  }
  return changed;
};

const propagateTypes = (doc: SbaseDoc, ctx: TypeCtx): void => {
  for (let changed = true; changed; ) changed = propagatePass(doc, ctx);
};

type Broken = { title: string; from: string; to: string };

/** The column of a ref when its type changed to another family, or null */
const brokenColumn = (ctx: TypeCtx, key: string): Broken | null => {
  if (!(key in ctx.newType) || sameTypeFamily(ctx.fields[key].uidt, ctx.newType[key])) return null;
  return { title: ctx.fields[key].title, from: ctx.fields[key].uidt, to: ctx.newType[key] };
};

// the first (by title) column a view works from whose type changed to another family, unless the view is already left out for a column that is not imported
const brokenByType = (ctx: TypeCtx, meta?: Record<string, unknown>): Broken | null => {
  if (!meta) return null;
  let found: Broken | null = null;
  for (const [k, v] of Object.entries(meta)) {
    if (VIEW_LAYOUT_KEYS.has(k)) continue;
    for (const r of collectRefs(v)) {
      const key = refKey(r);
      if (key in ctx.fields && ctx.resolved.fieldIncluded[key] === false) return null; // it does not use this column any more: see sbaseSelection
      const candidate = brokenColumn(ctx, key);
      if (candidate && (!found || candidate.title < found.title)) found = candidate;
    }
  }
  return found;
};

const noteFormulas = (ctx: TypeCtx, t: SbaseTable, keys: string[]): void => {
  const usesChanged = (meta?: Record<string, unknown>) => [...collectRefs(meta)].some((r) => refKey(r) in ctx.newType);
  for (const f of t.fields) {
    if (f.key in ctx.newType || f.system || !ctx.resolved.fieldIncluded[f.key]) continue;
    if (f.uidt === 'formula' && (mentionsAny(typeof f.meta?.formula === 'string' ? f.meta.formula : '', keys) || usesChanged(f.meta))) {
      noteColumn(ctx, f, 'uses a column whose type changed. Check that the formula still works.');
    }
  }
};

const noteViews = (ctx: TypeCtx, t: SbaseTable): void => {
  for (const v of t.views ?? []) {
    // a view built on a column whose type changed to one that does not read like the old one is not imported; the layout of a view cannot break
    const broken = brokenByType(ctx, v.meta);
    if (broken) ctx.notes.push(`The view "${v.title}" in table "${t.title}" will not be imported because it uses the column "${broken.title}", whose type changed from ${typeLabel(broken.from)} to ${typeLabel(broken.to)}.`);
  }
};

const noteConstraint = (ctx: TypeCtx, t: SbaseTable, c: NonNullable<SbaseTable['constraints']>[number], keys: string[]): void => {
  if (c.condition && mentionsAny(c.condition, keys)) ctx.notes.push(`The constraint "${c.title}" in table "${t.title}" will not be imported because it checks a column whose type changed.`);
  else if (!c.condition && (c.field_keys ?? []).some((k) => k in ctx.newType)) ctx.notes.push(`The unique key "${c.title}" in table "${t.title}" uses a column whose type changed. Check that its values are still unique.`);
};

const noteRules = (ctx: TypeCtx, t: SbaseTable, keys: string[]): void => {
  for (const tr of t.triggers ?? []) if (mentionsAny(tr.context, keys)) ctx.notes.push(`The trigger "${tr.title}" in table "${t.title}" uses a column whose type changed and was written for the old type.`);
  for (const fn of t.functions ?? []) if (mentionsAny(fn.context, keys)) ctx.notes.push(`The function "${fn.title}" in table "${t.title}" uses a column whose type changed and was written for the old type.`);
  for (const c of t.constraints ?? []) noteConstraint(ctx, t, c, keys);
  for (const k of t.primary_key ?? []) if (k in ctx.newType) ctx.notes.push(`The primary key column "${ctx.fields[k].title}" in table "${t.title}" changed type. Check that its values are still unique.`);
};

/** Which fields change type, by the same rules as the server (planTypes) */
export const resolveTypeChanges = (doc: SbaseDoc, sel: SbaseSelection, resolved: ResolvedSelection): TypeChanges => {
  const newType: Record<string, string> = {};
  const notes: string[] = [];
  const ctx: TypeCtx = { resolved, newType, notes, ...indexTypeFields(doc, sel) };
  planExplicitTypes(doc, sel, resolved, newType);
  if (Object.keys(newType).length === 0) return { newType, notes };
  propagateTypes(doc, ctx);
  const keys = Object.keys(newType);
  for (const t of doc.schema.tables) {
    if (!resolved.tableIncluded[t.key]) continue;
    noteFormulas(ctx, t, keys);
    noteViews(ctx, t);
    noteRules(ctx, t, keys);
  }
  // a change of type is not a warning by itself: only what depends on the field is told (above, and the primary key and unique keys here)
  return { newType, notes };
};

type RowIndex = { rows: Record<string, Map<string, Record<string, unknown>>>; files: Map<string, string> };

const buildRowIndex = (doc: SbaseDoc): RowIndex => {
  const rows: RowIndex['rows'] = {};
  for (const [tkey, t] of Object.entries(doc.data?.tables ?? {})) {
    rows[tkey] = new Map((t.rows ?? []).map((r) => [String(r._rid), r.values ?? {}]));
  }
  return { rows, files: new Map((doc.data?.attachments ?? []).map((a) => [String(a.ref), a.filename ?? ''] as [string, string])) };
};

const asList = (v: unknown): unknown[] => {
  if (v === null || v === undefined) return [];
  return Array.isArray(v) ? v : [v];
};

type FieldTextCtx = { doc: SbaseDoc; fields: Record<string, SbaseField>; index: RowIndex };

const rowsText = (ctx: FieldTextCtx, rids: unknown[], table: string, show: (values: Record<string, unknown>, rid: string) => string): string =>
  rids.map((r) => { const rid = String(r); const values = ctx.index.rows[table]?.get(rid); return values ? show(values, rid) : ''; }).filter(Boolean).join(SEPARATOR);

const withTarget = (meta: Record<string, unknown> | undefined): string => refKey(String((meta?.relation as { with?: string } | undefined)?.with ?? ''));

const linksText = (ctx: FieldTextCtx, f: SbaseField, row: Record<string, unknown>, depth: number): string => {
  const { doc, fields } = ctx;
  const target = withTarget(f.meta);
  let display = refKey(keyText(f.meta?.display_column_id));
  if (!display) display = doc.schema.tables.find((t) => t.key === target)?.fields.find((x) => !x.system && !['links', 'lookup', 'attachment'].includes(x.uidt))?.key ?? '';
  return rowsText(ctx, asList(row[f.key]), target, (values, rid) => (fields[display] && depth < 2 ? fieldText(ctx, fields[display], values, depth + 1) : rid));
};

const lookupText = (ctx: FieldTextCtx, f: SbaseField, row: Record<string, unknown>, depth: number): string => {
  const link = ctx.fields[refKey(keyText(f.meta?.link_column_id))];
  const column = ctx.fields[refKey(keyText(f.meta?.lookup_column_id))];
  if (!link || !column || depth >= 2) return '';
  return rowsText(ctx, asList(row[link.key]), withTarget(link.meta), (values) => fieldText(ctx, column, values, depth + 1));
};

/** The value of a field as text: a link as what its rows show, an attachment as its files, a lookup as the values it reads */
const fieldText = (ctx: FieldTextCtx, f: SbaseField, row: Record<string, unknown>, depth = 0): string => {
  if (f.uidt === 'links') return linksText(ctx, f, row, depth);
  if (f.uidt === 'lookup' || f.uidt === 'rollup') return lookupText(ctx, f, row, depth);
  if (f.uidt === 'attachment') return asList(row[f.key]).map((ref) => ctx.index.files.get(String(ref)) ?? '').filter(Boolean).join(SEPARATOR);
  return cellAsText(row[f.key]);
};

/** A value of a row for the type its field is given: the converted value, or why it does not fit */
export type CellConverter = (row: Record<string, unknown>, field: SbaseField) => ConvertResult;

/** The converter of a file, which reads the other rows a link, lookup or attachment needs */
export const makeCellConverter = (doc: SbaseDoc, newType: Record<string, string>): CellConverter => {
  const fields: Record<string, SbaseField> = {};
  for (const t of doc.schema.tables) for (const f of t.fields) fields[f.key] = f;
  let index: RowIndex | null = null;
  return (row, field) => {
    const to = newType[field.key];
    if (!to) return { ok: true, value: row[field.key] };
    if (['links', 'lookup', 'rollup', 'attachment'].includes(field.uidt)) {
      index ||= buildRowIndex(doc);
      const text = fieldText({ doc, fields, index }, field, row);
      return convertCell(to, text === '' ? null : text);
    }
    return convertCell(to, row[field.key]);
  };
};

/** The values of a field that do not fit its new type */
export type Misfits = { count: number; examples: string[]; message: string };

/** Notes a value of a row that does not fit: counted, with its first examples */
const recordMisfit = (byField: Record<string, Misfits>, f: SbaseField, error: string): void => {
  const m = (byField[f.key] ||= { count: 0, examples: [], message: error });
  m.count += 1;
  if (m.examples.length < 3) m.examples.push(error.replace(/^the value /, ''));
};

/** Counts, over all the rows of the file, the values that do not fit the new type of a field, and the rows they are in */
export const resolveMisfits = (doc: SbaseDoc, resolved: ResolvedSelection, newType: Record<string, string>): { byField: Record<string, Misfits>; rows: number } => {
  const byField: Record<string, Misfits> = {};
  const badRows = new Set<string>();
  if (Object.keys(newType).length === 0 || !doc.data?.tables) return { byField, rows: 0 };
  const convert = makeCellConverter(doc, newType);
  for (const t of doc.schema.tables) {
    if (!resolved.tableIncluded[t.key]) continue;
    const changed = t.fields.filter((f) => f.key in newType && !f.system && resolved.fieldIncluded[f.key]);
    if (changed.length === 0) continue;
    for (const row of doc.data.tables[t.key]?.rows ?? []) {
      for (const f of changed) {
        const r = convert(row.values ?? {}, f);
        if (r.ok) continue;
        recordMisfit(byField, f, r.error);
        badRows.add(`${t.key}|${row._rid}`);
      }
    }
  }
  return { byField, rows: badRows.size };
};
