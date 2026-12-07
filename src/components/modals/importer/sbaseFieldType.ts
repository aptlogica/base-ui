// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

import { ALLOWED_IMPORT_FIELD_TYPES } from './importFieldConfig';
import type { SbaseDoc, SbaseField } from './sbaseFile';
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
/** A date and a time written as an ISO date and time, with or without a zone */
const readDateTimeParts = (s: string): { date: string; time: string; zone: string } | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (!m || !validDay(+m[1], +m[2], +m[3]) || +m[4] > 23 || +m[5] > 59 || (m[6] !== undefined && +m[6] > 59)) return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}:${m[6] ?? '00'}`, zone: m[7] ?? '' };
};
/** A date and time as UTC in RFC 3339 form (no zone is UTC); a date alone is midnight */
const readDateTime = (text: string): string | null => {
  const s = text.trim();
  const p = readDateTimeParts(s);
  if (p) {
    const zone = p.zone === '' ? 'Z' : p.zone.length === 5 ? `${p.zone.slice(0, 3)}:${p.zone.slice(3)}` : p.zone;
    const t = new Date(`${p.date}T${p.time}${zone}`);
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

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[0-9+\-().\s]{3,}$/;

export type ConvertResult = { ok: true; value: unknown } | { ok: false; error: string };

/** Writes a value for the type a field is given; a value that does not fit says why. An empty value stays empty. */
export const convertCell = (to: string, v: unknown): ConvertResult => {
  const ok = (value: unknown): ConvertResult => ({ ok: true, value });
  const bad = (error: string): ConvertResult => ({ ok: false, error });
  if (v === null || v === undefined) return ok(null);
  if (typeof v === 'string' && v.trim() === '' && !isTextType(to)) return ok(null);
  const shown = cellAsText(v);
  switch (to) {
    case 'text':
    case 'longText':
      return ok(shown);
    case 'number':
    case 'year':
    case 'rating': {
      const n = asNumber(v);
      if (n === null || !Number.isInteger(n)) return bad(`the value "${shown}" cannot be read as ${typeLabel(to)}`);
      if (to === 'year' && (n < 1 || n > 9999)) return bad(`the value "${shown}" is not a year`);
      if (to === 'rating' && (n < 0 || n > 5)) return bad(`the value "${shown}" is not a rating from 0 to 5`);
      return ok(n);
    }
    case 'decimal':
    case 'currency':
    case 'percent': {
      const n = asNumber(v);
      return n === null ? bad(`the value "${shown}" cannot be read as ${typeLabel(to)}`) : ok(n);
    }
    case 'boolean': {
      if (typeof v === 'boolean') return ok(v);
      if (typeof v === 'string') {
        const t = v.trim().toLowerCase();
        if (['true', 'yes', 'y', '1'].includes(t)) return ok(true);
        if (['false', 'no', 'n', '0'].includes(t)) return ok(false);
      } else {
        const n = asNumber(v);
        if (n === 0 || n === 1) return ok(n === 1);
      }
      return bad(`the value "${shown}" cannot be read as Checkbox`);
    }
    case 'email':
    case 'phoneNumber':
    case 'url': {
      const text = shown.trim();
      const valid = to === 'email' ? EMAIL.test(text) : to === 'phoneNumber' ? PHONE.test(text) : text !== '' && !/\s/.test(text);
      return valid ? ok(text) : bad(`the value "${shown}" is not a valid ${typeLabel(to)}`);
    }
    case 'date':
    case 'datetime':
    case 'time': {
      const read = to === 'date' ? readDate : to === 'datetime' ? readDateTime : readTime;
      const out = typeof v === 'string' ? read(v) : null;
      return out === null ? bad(`the value "${shown}" cannot be read as ${typeLabel(to)}`) : ok(out);
    }
    case 'json': {
      if (typeof v === 'string') {
        try { return ok(JSON.parse(v)); } catch { return bad(`the value "${v}" is not valid JSON`); }
      }
      return ok(v);
    }
    default:
      return ok(v);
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

/** Which fields change type, by the same rules as the server (planTypes) */
export const resolveTypeChanges = (doc: SbaseDoc, sel: SbaseSelection, resolved: ResolvedSelection): TypeChanges => {
  const newType: Record<string, string> = {};
  const notes: string[] = [];
  const fields: Record<string, SbaseField> = {};
  const tableOf: Record<string, string> = {};
  const tableTitle: Record<string, string> = {};
  const relations: Record<string, string[]> = {};
  for (const t of doc.schema.tables) {
    tableTitle[t.key] = (sel.tables[t.key]?.title ?? t.title);
    for (const f of t.fields) {
      fields[f.key] = f; tableOf[f.key] = t.key;
      const rel = relationOf(f);
      if (rel && f.uidt === 'links') (relations[rel] ||= []).push(f.key);
    }
  }
  const explicit = new Set<string>();
  for (const t of doc.schema.tables) {
    if (!resolved.tableIncluded[t.key]) continue;
    for (const f of t.fields) {
      if (f.system || !resolved.fieldIncluded[f.key]) continue;
      const want = sel.tables[t.key]?.fields[f.key]?.uidt;
      if (want && want !== f.uidt) { newType[f.key] = want; explicit.add(f.key); }
    }
  }
  if (Object.keys(newType).length === 0) return { newType, notes };
  const note = (f: SbaseField, text: string) => notes.push(`The column "${f.title}" in table "${tableTitle[tableOf[f.key]]}" ${text}`);
  for (let changed = true; changed; ) {
    changed = false;
    for (const t of doc.schema.tables) {
      if (!resolved.tableIncluded[t.key]) continue;
      for (const f of t.fields) {
        if (f.system || !resolved.fieldIncluded[f.key] || f.key in newType) continue;
        if (f.uidt === 'links') {
          const other = (relations[relationOf(f)] ?? []).find((m) => m !== f.key && m in newType);
          if (other) { newType[f.key] = 'longText'; note(f, `will become text because the other end of the link, "${fields[other].title}", changed type.`); changed = true; }
        } else if (f.uidt === 'lookup' || f.uidt === 'rollup') {
          const through = [...collectRefs(f.meta)].some((r) => refKey(r) in newType || (relations[refKey(r)] ?? []).some((m) => m in newType));
          if (through) { newType[f.key] = 'longText'; note(f, 'will become text because it reads through a link or column whose type changed.'); changed = true; }
        }
      }
    }
  }
  const keys = Object.keys(newType);
  const usesChanged = (meta?: Record<string, unknown>) => [...collectRefs(meta)].some((r) => refKey(r) in newType);
  // the first (by title) column a view works from whose type changed to another family, unless the view is already left out for a column that is not imported
  const brokenByType = (meta?: Record<string, unknown>): { title: string; from: string; to: string } | null => {
    if (!meta) return null;
    let found: { title: string; from: string; to: string } | null = null;
    for (const [k, v] of Object.entries(meta)) {
      if (VIEW_LAYOUT_KEYS.has(k)) continue;
      for (const r of collectRefs(v)) {
        const key = refKey(r);
        if (key in fields && resolved.fieldIncluded[key] === false) return null; // it does not use this column any more: see sbaseSelection
        if (!(key in newType) || sameTypeFamily(fields[key].uidt, newType[key])) continue;
        if (!found || fields[key].title < found.title) found = { title: fields[key].title, from: fields[key].uidt, to: newType[key] };
      }
    }
    return found;
  };
  for (const t of doc.schema.tables) {
    if (!resolved.tableIncluded[t.key]) continue;
    for (const f of t.fields) {
      if (f.key in newType || f.system || !resolved.fieldIncluded[f.key]) continue;
      if (f.uidt === 'formula' && (mentionsAny(typeof f.meta?.formula === 'string' ? f.meta.formula : '', keys) || usesChanged(f.meta))) {
        note(f, 'uses a column whose type changed. Check that the formula still works.');
      }
    }
    for (const v of t.views ?? []) {
      // a view built on a column whose type changed to one that does not read like the old one is not imported; the layout of a view cannot break
      const broken = brokenByType(v.meta);
      if (broken) notes.push(`The view "${v.title}" in table "${t.title}" will not be imported because it uses the column "${broken.title}", whose type changed from ${typeLabel(broken.from)} to ${typeLabel(broken.to)}.`);
    }
    for (const tr of t.triggers ?? []) if (mentionsAny(tr.context, keys)) notes.push(`The trigger "${tr.title}" in table "${t.title}" uses a column whose type changed and was written for the old type.`);
    for (const fn of t.functions ?? []) if (mentionsAny(fn.context, keys)) notes.push(`The function "${fn.title}" in table "${t.title}" uses a column whose type changed and was written for the old type.`);
    for (const c of t.constraints ?? []) {
      if (c.condition && mentionsAny(c.condition, keys)) notes.push(`The constraint "${c.title}" in table "${t.title}" will not be imported because it checks a column whose type changed.`);
      else if (!c.condition && (c.field_keys ?? []).some((k) => k in newType)) notes.push(`The unique key "${c.title}" in table "${t.title}" uses a column whose type changed. Check that its values are still unique.`);
    }
    for (const k of t.primary_key ?? []) if (k in newType) notes.push(`The primary key column "${fields[k].title}" in table "${t.title}" changed type. Check that its values are still unique.`);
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

/** The value of a field as text: a link as what its rows show, an attachment as its files, a lookup as the values it reads */
const fieldText = (doc: SbaseDoc, fields: Record<string, SbaseField>, index: RowIndex, f: SbaseField, row: Record<string, unknown>, depth = 0): string => {
  const list = (v: unknown): unknown[] => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [v]);
  const rowsText = (rids: unknown[], table: string, show: (values: Record<string, unknown>, rid: string) => string) =>
    rids.map((r) => { const rid = String(r); const values = index.rows[table]?.get(rid); return values ? show(values, rid) : ''; }).filter(Boolean).join(SEPARATOR);
  const withTarget = (meta: Record<string, unknown> | undefined) => refKey(String((meta?.relation as { with?: string } | undefined)?.with ?? ''));
  if (f.uidt === 'links') {
    const target = withTarget(f.meta);
    let display = refKey(String(f.meta?.display_column_id ?? ''));
    if (!display) display = doc.schema.tables.find((t) => t.key === target)?.fields.find((x) => !x.system && !['links', 'lookup', 'attachment'].includes(x.uidt))?.key ?? '';
    return rowsText(list(row[f.key]), target, (values, rid) => (fields[display] && depth < 2 ? fieldText(doc, fields, index, fields[display], values, depth + 1) : rid));
  }
  if (f.uidt === 'lookup' || f.uidt === 'rollup') {
    const link = fields[refKey(String(f.meta?.link_column_id ?? ''))];
    const column = fields[refKey(String(f.meta?.lookup_column_id ?? ''))];
    if (!link || !column || depth >= 2) return '';
    return rowsText(list(row[link.key]), withTarget(link.meta), (values) => fieldText(doc, fields, index, column, values, depth + 1));
  }
  if (f.uidt === 'attachment') return list(row[f.key]).map((ref) => index.files.get(String(ref)) ?? '').filter(Boolean).join(SEPARATOR);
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
      const text = fieldText(doc, fields, index, field, row);
      return convertCell(to, text === '' ? null : text);
    }
    return convertCell(to, row[field.key]);
  };
};

/** The values of a field that do not fit its new type */
export type Misfits = { count: number; examples: string[]; message: string };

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
        const m = (byField[f.key] ||= { count: 0, examples: [], message: r.error });
        m.count += 1;
        if (m.examples.length < 3) m.examples.push(r.error.replace(/^the value /, ''));
        badRows.add(`${t.key}|${row._rid}`);
      }
    }
  }
  return { byField, rows: badRows.size };
};
