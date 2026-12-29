// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
/* eslint-disable sonarjs/cognitive-complexity */
import { linkItemLabel, linkItems } from './linkValues';

export type FilterOp =
  | 'is equal'
  | 'is not equal'
  | 'contains'
  | 'does not contain'
  | 'is empty'
  | 'is not empty'
  | 'greater than'
  | 'less than'
  | 'less than or equal'
  | 'greater than or equal'
  | 'before'
  | 'after'
  | 'is'
  | 'is checked'
  | 'is not checked'
  | 'is not'
  | 'contains any of'
  | 'does not contains any of'
  | 'range';

const isEmpty = (v: any) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

export interface DateRangeValue {
  from: string;
  to: string;
}

// Export for use in FilterPopover: date filters store a {from,to} range, never a condition
export const parseDateRangeValue = (val: any): DateRangeValue => {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return { from: String(val.from || ''), to: String(val.to || '') };
  }
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === 'object') {
        return { from: String(parsed.from || ''), to: String(parsed.to || '') };
      }
    } catch {
      // Not JSON: treat the raw string as a single-day value (legacy plain date values)
      return { from: val, to: val };
    }
  }
  return { from: '', to: '' };
};

// Only a non-empty "from" makes a date range filter's stored value non-empty
export const normalizeDateRangeValue = (range: DateRangeValue): string => {
  return range.from ? JSON.stringify({ from: range.from, to: range.to || '' }) : '';
};

// Export for use in FilterPopover: "Jan 15, 2026" for a single day, "Jan 1 – Jan 31, 2026" for a range
export const formatDateRangeDisplay = (range: DateRangeValue): string => {
  const formatOne = (iso: string): string => {
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return iso;
    const date = new Date(y, m - 1, d);
    return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  if (!range.from) return '';
  const to = range.to || range.from;
  return to === range.from ? formatOne(range.from) : `${formatOne(range.from)} – ${formatOne(to)}`;
};

// Export parseMultiSelectValue for use in FilterPopover
export const parseMultiSelectValue = (val: any): string[] => {
  if (Array.isArray(val)) {
    return val.map((item: any) => {
      // If item is an object with an 'option' property, extract it
      if (item && typeof item === 'object' && 'option' in item) {
        return String(item.option);
      }
      // Otherwise, convert to string
      return String(item);
    });
  }
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed.map((item: any) => {
          // If item is an object with an 'option' property, extract it
          if (item && typeof item === 'object' && 'option' in item) {
            return String(item.option);
          }
          // Otherwise, convert to string
          return String(item);
        });
      }
      return val ? [val] : [];
    } catch {
      return val ? [val] : [];
    }
  }
  return val == null ? [] : [String(val)];
};

// Internal use only - keep normalizeMultiSelect for backward compatibility
const normalizeMultiSelect = parseMultiSelectValue;


const parseColumnMeta = (meta: unknown): Record<string, any> => {
  if (typeof meta === 'string') {
    try {
      const parsed = JSON.parse(meta);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return meta && typeof meta === 'object' ? (meta as Record<string, any>) : {};
};

// How many decimals a column shows, read the same way the grid reads it: a decimal column holds a pattern such as
// "1.0" (one decimal) or "1.00" (two), a currency column a plain number. null when the column shows the stored value
// as it is (any other type).
export const getDisplayDecimals = (column: any): number | null => {
  const type = String(column?.type || column?.uidt || '');
  if (type !== 'decimal' && type !== 'currency') return null;
  const meta = { ...parseColumnMeta(column?.meta), ...parseColumnMeta(column?.config) };
  const precision = meta.precision;
  if (type === 'decimal') {
    if (typeof precision === 'string' && precision.includes('.')) {
      const parts = precision.split('.');
      return parts[1] ? parts[1].length : 2;
    }
    return 2;
  }
  return Number.isFinite(Number(precision)) && precision !== '' && precision != null ? Number(precision) : 2;
};

// A number as the column shows it (73.09 in a one-decimal column is 73.1), so a filter and a search compare what
// the user sees. A value that is not a number is returned unchanged.
export const roundToDisplay = (value: any, column: any): any => {
  const decimals = getDisplayDecimals(column);
  if (decimals === null || value === null || value === undefined || value === '') return value;
  const n = Number(value);
  return Number.isNaN(n) ? value : Number(n.toFixed(decimals));
};

const toNumber = (v: any): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
};

const toDate = (v: any): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const t = Date.parse(String(v));
  return Number.isNaN(t) ? null : t;
};

// A value as text: an object (a record or a list) is written as JSON, anything else as its own text
const valueToText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value as string | number | boolean);
};

// The seconds since midnight of a time of day: H:mm or H:mm:ss, in 24 hours or with AM / PM ("9:30 PM"). null when it
// is not a time.
export const timeToSeconds = (value: unknown): number | null => {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AaPp][Mm]))?$/.exec(valueToText(value).trim());
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const seconds = Number(m[3] || 0);
  if (m[4]) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (m[4].toUpperCase() === 'PM' ? 12 : 0);
  }
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return hours * 3600 + minutes * 60 + seconds;
};

// A time of day compared by the time it is (09:00 equals 9:00:00 and 9:00 AM). A value that is not a time is equal only
// to the same text, and is neither before nor after a time.
const evaluateTimeComparison = (raw: any, op: string, val: any): boolean => {
  const have = timeToSeconds(raw);
  const want = timeToSeconds(val);
  const known = have !== null && want !== null;
  const same = known ? have === want : valueToText(raw) === String(val);
  if (op === 'is equal') return same;
  if (op === 'is not equal') return !same;
  if (op === 'before') return known && have < want;
  if (op === 'after') return known && have > want;
  return true;
};

const evaluateStringComparison = (raw: any, op: string, val: any): boolean => {
  const s = valueToText(raw);
  if (op === 'is equal') return s === String(val);
  if (op === 'is not equal') return s !== String(val);
  if (op === 'contains') return s.toLowerCase().includes(String(val).toLowerCase());
  if (op === 'does not contain') return !s.toLowerCase().includes(String(val).toLowerCase());
  return true;
};

// Turns the cell of a link field into the text of each linked row (the display column of the linked table). The grid
// builds one from the records of the linked table; without one a linked row is named by its key.
export type LinkLabelResolver = (cell: unknown) => string[];
export type LinkLabelResolvers = Record<string, LinkLabelResolver>;

const defaultLinkLabels: LinkLabelResolver = cell => linkItems(cell).map(linkItemLabel);

// A link is compared with a list of names, like a multi-select: "is equal" when both lists have the same names,
// "contains any of" when a linked row has one of the names, "does not contain any of" when none does (so also a row with
// no links). Names are compared without case and surrounding spaces.
// The names a condition on a link or a lookup holds. A link condition holds a list (the chosen records); a lookup
// condition is plain text typed by the user, where a comma separates the values (as the export filter reads it).
const conditionNames = (val: any): string[] => {
  const names = parseMultiSelectValue(val);
  if (names.length === 1 && typeof val === 'string' && !val.trim().startsWith('[')) {
    return val.split(',').map(part => part.trim()).filter(Boolean);
  }
  return names;
};

// What a lookup cell shows, as a list of texts: one value, a list of values, or nothing. An item that is a record
// (an object) is written as JSON.
export const lookupLabels = (cell: unknown): string[] => {
  const items = Array.isArray(cell) ? cell : [cell];
  return items
    .filter(item => item !== null && item !== undefined && item !== '')
    .map(valueToText);
};

// The calendar day (yyyy-MM-dd) of a date or date time text: a date alone is kept as it is, a date time is the day it falls
// on in the browser's time zone (as the lookup cell shows it). null when the text is not a date.
const dayOf = (text: string): string | null => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text.trim())) return text.trim();
  const t = Date.parse(text);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const evaluateLinkComparison = (labels: string[], op: string, val: any): boolean => {
  if (op === 'is empty') return labels.length === 0;
  if (op === 'is not empty') return labels.length > 0;
  const norm = (text: string) => text.trim().toLowerCase();
  const have = new Set(labels.map(norm));
  const want = new Set(conditionNames(val).map(norm));
  // No record chosen yet: the condition is not finished, so it does not hide any row.
  if (want.size === 0) return true;
  const hasAny = [...have].some(name => want.has(name));
  const same = have.size === want.size && [...have].every(name => want.has(name));
  if (op === 'is equal') return same;
  if (op === 'is not equal') return !same;
  if (op === 'contains any of') return hasAny;
  if (op === 'does not contain any of' || op === 'does not contains any of') return !hasAny;
  return true;
};

// Every value a lookup cell holds, as text (a value that is a list, as a multi-select is, is spread)
const flattenLookup = (cell: unknown): string[] => {
  if (Array.isArray(cell)) return cell.flatMap(flattenLookup);
  if (cell === null || cell === undefined || cell === '') return [];
  return [valueToText(cell)];
};

// A condition with these operators holds when NO value matches; the others hold when ANY value matches
const NEGATIVE_OPERATORS = new Set(['is not equal', 'does not contain', 'does not contain any of', 'does not contains any of']);

// Matches the values of a lookup cell with the condition of the field type the lookup shows
const matchesLookupValues = (raw: unknown, f: any): boolean => {
  const values = flattenLookup(raw);
  const op = f.operator;
  if (op === 'is empty') return values.length === 0;
  if (op === 'is not empty') return values.length > 0;

  const ids = (text: any) => String(text ?? '').split(',').map(part => part.trim()).filter(Boolean);
  if (f.lookupType === 'user') {
    const wanted = new Set(ids(f.value));
    if (wanted.size === 0) return true;
    const found = values.flatMap(ids).some(id => wanted.has(id));
    return op === 'is not equal' ? !found : found;
  }
  if (f.lookupType === 'multiSelect') {
    // all the options the lookup shows, as one multi-select value
    return matchesFilter({ data: { __lookup: values } }, { ...f, column: '__lookup', lookupType: undefined }, [{ key: '__lookup', type: 'multiSelect' }]);
  }
  // percent (numbers), time (times of day) and json (text): each value is compared as a cell of that type
  const one = (value: string) =>
    matchesFilter({ data: { __lookup: value } }, { ...f, column: '__lookup', lookupType: undefined }, [{ key: '__lookup', type: f.lookupType }]);
  if (values.length === 0) return NEGATIVE_OPERATORS.has(op);
  return NEGATIVE_OPERATORS.has(op) ? values.every(one) : values.some(one);
};

export const matchesFilter = (card: any, f: any, columns: any, linkLabels?: LinkLabelResolvers): boolean => {
  const findColumnByKey = (key: string) =>
    columns.find((c: any) => c.key === key || c.id === key || c.title === key || c.column_name === key);

  const col = findColumnByKey(f.column);
  if (!col) return true;

  const dataKey = col.key || col.column_name;
  const raw = card?.data?.[dataKey as string] ?? card?.[dataKey as string];
  const type = String(col?.type || col?.uidt);
  const op = f.operator;
  const val = f.value;

  if (type === 'links') {
    return evaluateLinkComparison((linkLabels?.[String(dataKey)] ?? defaultLinkLabels)(raw), op, val);
  }
  // A lookup of a date or date time field is filtered by a date range: a row matches when one of its dates is in it
  if (type === 'lookup' && op === 'range') {
    const range = parseDateRangeValue(val);
    if (!range.from) return true;
    const to = range.to || range.from;
    return lookupLabels(raw).some(item => {
      const day = dayOf(item);
      return day !== null && day >= range.from.slice(0, 10) && day <= to.slice(0, 10);
    });
  }
  // A lookup of a percent, multi-select, user or JSON field is filtered as that field is, on the values it holds
  if (type === 'lookup' && f.lookupType) {
    return matchesLookupValues(raw, f);
  }
  // A lookup is compared the same way as a link, by the texts of the values it shows
  if (type === 'lookup') {
    return evaluateLinkComparison((linkLabels?.[String(dataKey)] ?? lookupLabels)(raw), op, val);
  }

  if (op === 'is empty') return isEmpty(raw);
  if (op === 'is not empty') return !isEmpty(raw);

  switch (type) {
    case 'multiSelect': {
      const rawArr = normalizeMultiSelect(raw);
      const valArr = normalizeMultiSelect(val);
      const setEquals = (a: string[], b: string[]) => {
        if (a.length !== b.length) return false;
        const sa = new Set(a);
        const sb = new Set(b);
        if (sa.size !== sb.size) return false;
        for (const x of sa) if (!sb.has(x)) return false;
        return true;
      };
      const hasAny = (a: string[], b: string[]) => a.some(x => b.includes(x));

      if (op === 'is equal') return setEquals(rawArr, valArr);
      if (op === 'is not equal') return !setEquals(rawArr, valArr);
      if (op === 'contains any of') return hasAny(rawArr, valArr);
      if (op === 'does not contain any of' || op === 'does not contains any of') return !hasAny(rawArr, valArr);
      return true;
    }
    case 'select': {
      const s = raw == null ? '' : String(raw);
      if (op === 'is equal') return s === String(val);
      if (op === 'is not equal') return s !== String(val);

      // Extracted logic for determining values
      let values: string[];
      if (typeof val === 'string') {
        values = val.split(',').map(v => v.trim());
      } else if (Array.isArray(val)) {
        values = val;
      } else {
        values = [val];
      }

      if (op === 'contains any of') return values.some(v => s === String(v));
      if (op === 'does not contain any of' || op === 'does not contains any of') return !values.some(v => s === String(v));

      return true;
    }

    case 'time': {
      return evaluateTimeComparison(raw, op, val);
    }
    case 'text':
    case 'email':
    case 'longText':
    case 'json':
    case 'url':
    case 'uuid': {
      return evaluateStringComparison(raw, op, val);
    }
    case 'boolean': {
      const isTrue = raw === true || String(raw).toLowerCase() === 'true' || String(raw) === '1';
      if (op === 'is checked') return isTrue === true;
      if (op === 'is not checked') return isTrue === false;
      return true;
    }
    case 'number':
    case 'decimal':
    case 'currency':
    case 'percent':
    case 'year':
    case 'rating':
    case 'duration': {
      // A decimal or currency column is compared as it is shown: 73.09 in a one-decimal column is 73.1
      const n = toNumber(roundToDisplay(raw, col));
      const t = toNumber(roundToDisplay(val, col));
      if (n === null || t === null) return false;
      if (op === 'is equal') return n === t;
      if (op === 'is not equal') return n !== t;
      if (op === 'greater than') return n > t;
      if (op === 'less than') return n < t;
      if (op === 'less than or equal') return n <= t;
      if (op === 'greater than or equal') return n >= t;
      if (op === 'is empty') return n == null;
      if (op === 'is not empty') return n != null;
      return true;
    }
    case 'date':
    case 'datetime': {
      // No conditions for dates: the filter value is always a {from,to} range,
      // inclusive on both ends; a blank "to" means a single-day filter.
      const range = parseDateRangeValue(val);
      if (!range.from) return false;
      const d = toDate(raw);
      const fromMs = toDate(range.from);
      const toMs = toDate(range.to || range.from);
      if (d === null || fromMs === null || toMs === null) return false;
      return d >= fromMs && d <= toMs;
    }
    default: {
      return evaluateStringComparison(raw, op, val);
    }
  }
};


export const applyFilters = (cards: any[], filters: any[], columns: any, linkLabels?: LinkLabelResolvers) => {
  if (!Array.isArray(filters) || filters.length === 0) return cards;

  return cards.filter(card => {
    // If no filters, include all cards
    if (filters.length === 0) return true;

    // First filter always applies
    let result = matchesFilter(card, filters[0], columns, linkLabels);

    // Apply remaining filters with their logic
    for (let i = 1; i < filters.length; i++) {
      const filter = filters[i];
      const matches = matchesFilter(card, filter, columns, linkLabels);

      // The logic property determines how this filter combines with previous result
      // Default to 'AND' for backward compatibility
      const logic = filter.logic || 'AND';

      if (logic === 'OR') {
        // For OR, include if either previous result OR current filter matches
        result = result || matches;
      } else {
        // For AND, include only if both previous result AND current filter match
        result = result && matches;
      }

      // No early stop when the result is false: a later OR condition can still make the row match
    }

    return result;
  });
};

// Filter validation utilities
export interface FilterCondition {
  column: string;
  operator: string;
  value: string;
  logic?: 'AND' | 'OR';
  // a lookup condition: the type of the field the lookup shows (date, time, percent, multiSelect, user, json)
  lookupType?: string;
}

/**
 * Check if an operator requires a value (e.g., 'is empty' doesn't need a value)
 */
export const operatorRequiresValue = (operator: string): boolean => {
  return !['is empty', 'is not empty', 'is checked', 'is not checked'].includes(operator);
};

/**
 * Check if a filter is complete and valid
 */
export const isFilterComplete = (filter: Partial<FilterCondition>, inputValue?: string): boolean => {
  if (!filter.column) return false;

  const value = inputValue === undefined ? (filter.value || '').trim() : inputValue.trim();

  if (operatorRequiresValue(filter.operator || '')) {
    return value.length > 0;
  }

  // Operators that don't require values are valid if column and operator are set
  return true;
};

export const FIELD_TYPE_OPERATORS: Record<string, { value: FilterOp; label: string }[]> = {
  text: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains', label: 'contains' },
    { value: 'does not contain', label: 'does not contain' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  json: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains', label: 'contains' },
    { value: 'does not contain', label: 'does not contain' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  email: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains', label: 'contains' },
    { value: 'does not contain', label: 'does not contain' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  url: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains', label: 'contains' },
    { value: 'does not contain', label: 'does not contain' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  uuid: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains', label: 'contains' },
    { value: 'does not contain', label: 'does not contain' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  longText: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains', label: 'contains' },
    { value: 'does not contain', label: 'does not contain' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  number: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'less than', label: 'less than' },
    { value: 'less than or equal', label: 'less than or equal' },
    { value: 'greater than', label: 'greater than' },
    { value: 'greater than or equal', label: 'greater than or equal' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  decimal: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'less than', label: 'less than' },
    { value: 'less than or equal', label: 'less than or equal' },
    { value: 'greater than', label: 'greater than' },
    { value: 'greater than or equal', label: 'greater than or equal' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  currency: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'less than', label: 'less than' },
    { value: 'less than or equal', label: 'less than or equal' },
    { value: 'greater than', label: 'greater than' },
    { value: 'greater than or equal', label: 'greater than or equal' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  percent: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'less than', label: 'less than' },
    { value: 'less than or equal', label: 'less than or equal' },
    { value: 'greater than', label: 'greater than' },
    { value: 'greater than or equal', label: 'greater than or equal' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  year: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'less than', label: 'less than' },
    { value: 'less than or equal', label: 'less than or equal' },
    { value: 'greater than', label: 'greater than' },
    { value: 'greater than or equal', label: 'greater than or equal' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' }
  ],
  select: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains any of', label: 'contains any of' },
    { value: 'does not contains any of', label: 'does not contains any of' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' }
  ],
  multiSelect: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains any of', label: 'contains any of' },
    { value: 'does not contains any of', label: 'does not contains any of' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' }
  ],
  boolean: [
    { value: 'is checked', label: 'is checked' },
    { value: 'is not checked', label: 'is not checked' },
  ],
  date: [
    { value: 'range', label: 'is within' },
  ],
  datetime: [
    { value: 'range', label: 'is within' },
  ],
  auditCreatedTime: [
    { value: 'range', label: 'is within' },
  ],
  auditLastModifiedTime: [
    { value: 'range', label: 'is within' },
  ],
  time: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'before', label: 'before' },
    { value: 'after', label: 'after' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  rating: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'less than', label: 'less than' },
    { value: 'less than or equal', label: 'less than or equal' },
    { value: 'greater than', label: 'greater than' },
    { value: 'greater than or equal', label: 'greater than or equal' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  // A link is compared with a list of the names it shows, like a multi-select field
  links: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains any of', label: 'contains any of' },
    { value: 'does not contains any of', label: 'does not contains any of' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  // A lookup is compared as a list of texts, with the same operators as a link
  lookup: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'contains any of', label: 'contains any of' },
    { value: 'does not contains any of', label: 'does not contains any of' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  default: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ],
  duration: [
    { value: 'is equal', label: 'is equal' },
    { value: 'is not equal', label: 'is not equal' },
    { value: 'less than', label: 'less than' },
    { value: 'less than or equal', label: 'less than or equal' },
    { value: 'greater than', label: 'greater than' },
    { value: 'greater than or equal', label: 'greater than or equal' },
    { value: 'is empty', label: 'is empty' },
    { value: 'is not empty', label: 'is not empty' },
  ]
};

/**
 * Get the default operator for a field type
 */
export const getDefaultOperator = (fieldType: string): FilterOp => {
  const operators = FIELD_TYPE_OPERATORS[fieldType] || FIELD_TYPE_OPERATORS.default;
  return operators[0]?.value || 'is equal';
};

/**
 * Format duration value for display
 * Duration values are stored in MINUTES
 */
export const formatDurationValue = (value: string | number, format: string = 'h:mm'): string => {
  const durationInMinutes = value ? Number(value) : 0;

  // Convert minutes to seconds for detailed formats
  const totalSeconds = Math.floor(durationInMinutes * 60);

  if (format === 'h:mm') {
    const hours = Math.floor(durationInMinutes / 60);
    const minutes = Math.floor(durationInMinutes % 60);
    return `${hours}:${minutes.toString().padStart(2, '0')}`;
  } else if (format === 'h:mm:ss' || format.startsWith('h:mm:ss.')) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  } else if (format === 'd:h:mm') {
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return days > 0
      ? `${days}:${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`
      : `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  }

  return String(durationInMinutes);
};

/**
 * Normalize filter value before saving
 * For operators that don't require values, return empty string
 */
export const normalizeFilterValue = (filter: Partial<FilterCondition>, inputValue?: string): string => {
  if (!operatorRequiresValue(filter.operator || '')) {
    return '';
  }

  const value = inputValue === undefined ? (filter.value || '').trim() : inputValue.trim();
  return value;
};

/**
 * Get visible columns for filtering (excludes system fields and non-filterable fields)
 */
export const getVisibleColumns = (columns: any[], fieldsToExclude: string[] = []): any[] => {
  const excludedTypes = new Set(fieldsToExclude.map(type => String(type).toLowerCase()));

  return columns.filter(col => {
    const key = String(col.key || '').toLowerCase();
    const columnName = String(col.column_name || '').toLowerCase();
    const columnType = String(col.uidt || col.type || '').toLowerCase();

    if (key === 'id' || columnName === 'id') {
      return false;
    }

    return !excludedTypes.has(columnType);
  });
};
