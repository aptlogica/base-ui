// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { FieldType } from '../../../types/fieldTypes';

const PHONE_RE = /^[+]?[0-9()\-\s]{7,}$/;
const INTEGER_RE = /^-?\d+$/;
const DECIMAL_RE = /^-?\d+\.\d+$/;
const PERCENT_RE = /^-?\d+(\.\d+)?%$/;
const CURRENCY_RE = /^\p{Sc}?\s?-?\d{1,3}(,\d{3})*(\.\d+)?$/u;
const BOOLEAN_TRUE = new Set(['true', 'yes', 'y', '1', 'checked']);
const BOOLEAN_FALSE = new Set(['false', 'no', 'n', '0', 'unchecked']);

const isEmailLike = (value: string): boolean => {
  const at = value.indexOf('@');
  if (at <= 0 || at !== value.lastIndexOf('@')) return false;

  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  const dot = domain.indexOf('.');

  if (!local || !domain || dot <= 0 || dot >= domain.length - 1) return false;
  return !/\s/.test(value);
};

const getUrlRemainder = (value: string): string | null => {
  const lower = value.toLowerCase();

  if (lower.startsWith('https://')) return value.slice(8);
  if (lower.startsWith('http://')) return value.slice(7);
  if (lower.startsWith('www.')) return value.slice(4);

  return null;
};

const isUrlLike = (value: string): boolean => {
  const rest = getUrlRemainder(value);
  if (!rest || /\s/.test(rest)) return false;

  const first = rest[0];
  return Boolean(first) && !'/$.?#'.includes(first);
};

const isDateLike = (value: string): boolean => {
  if (!value) return false;
  const parsed = Date.parse(value);
  return !Number.isNaN(parsed);
};

const validDay = (y: number, m: number, d: number): boolean => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

/** A date the import reads as it is: YYYY-MM-DD, or DD/MM/YYYY (day first, as the server reads it), and a day that exists */
const isStrictDate = (value: string): boolean => {
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (m) return validDay(+m[1], +m[2], +m[3]);
  m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return !!m && validDay(+m[3], +m[2], +m[1]);
};

/** An ISO date and time, with or without a zone, on a day and a time that exist */
const ISO_HEAD = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(.*)$/;
const ISO_SECONDS = /^(?::(\d{2})(?:\.\d+)?)?/;
const ISO_ZONE = /^(Z|[+-]\d{2}:?\d{2})?$/;
/** What follows the minutes of an ISO time: optional seconds (with a fraction), then an optional zone */
const isoTail = (rest: string): { second: string | undefined; zone: string | undefined } | null => {
  const seconds = ISO_SECONDS.exec(rest);
  const zone = seconds ? ISO_ZONE.exec(rest.slice(seconds[0].length)) : null;
  return seconds && zone ? { second: seconds[1], zone: zone[1] } : null;
};
const isStrictDateTime = (value: string): boolean => {
  const head = ISO_HEAD.exec(value);
  const tail = head ? isoTail(head[6]) : null;
  if (!head || !tail) return false;
  const second = tail.second;
  return validDay(+head[1], +head[2], +head[3]) && +head[4] < 24 && +head[5] < 60 && (second === undefined || +second < 60);
};

/** A time of day: 18:30, 18:30:05 or 6:30 PM */
const isStrictTime = (value: string): boolean => {
  let m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (m) return +m[1] < 24 && +m[2] < 60 && (m[3] === undefined || +m[3] < 60);
  m = /^(\d{1,2}):(\d{2})(?::(\d{2}))? ?(AM|PM)$/i.exec(value);
  return !!m && +m[1] >= 1 && +m[1] <= 12 && +m[2] < 60 && (m[3] === undefined || +m[3] < 60);
};

const includesAny = (name: string, terms: string[]): boolean => {
  return terms.some((term) => name.includes(term));
};

const startsWithAny = (name: string, terms: string[]): boolean => {
  return terms.some((term) => name.startsWith(term));
};

const allSamplesMatch = (samples: string[], predicate: (value: string) => boolean): boolean => {
  return samples.every(predicate);
};

const isBooleanValue = (value: string): boolean => {
  const normalized = value.toLowerCase();
  return BOOLEAN_TRUE.has(normalized) || BOOLEAN_FALSE.has(normalized);
};

interface TypeInferenceRule {
  match: (name: string, samples: string[]) => boolean;
  fieldType: string;
}

const TYPE_INFERENCE_RULES: TypeInferenceRule[] = [
  {
    match: (_name, samples) => allSamplesMatch(samples, (value) => INTEGER_RE.test(value)),
    fieldType: FieldType.Number,
  },
  {
    match: (name, samples) => name.includes('email') || allSamplesMatch(samples, isEmailLike),
    fieldType: FieldType.Email,
  },
  {
    match: (name, samples) => includesAny(name, ['url', 'website']) || allSamplesMatch(samples, isUrlLike),
    fieldType: FieldType.URL,
  },
  {
    // the dates and times come before the phone rule: 2026-12-31 is made of digits and hyphens, so it would read as a phone
    // number. They are guessed from the values alone, and only when every sample is one the import can read.
    match: (_name, samples) => allSamplesMatch(samples, isStrictDate),
    fieldType: FieldType.Date,
  },
  {
    match: (_name, samples) => allSamplesMatch(samples, isStrictDateTime),
    fieldType: FieldType.DateTime,
  },
  {
    match: (_name, samples) => allSamplesMatch(samples, isStrictTime),
    fieldType: FieldType.Time,
  },
  {
    match: (name, samples) => includesAny(name, ['phone', 'mobile']) || allSamplesMatch(samples, (value) => PHONE_RE.test(value)),
    fieldType: FieldType.PhoneNumber,
  },
  {
    match: (name, samples) =>
      startsWithAny(name, ['is_', 'has_']) ||
      includesAny(name, ['enabled', 'active']) ||
      allSamplesMatch(samples, isBooleanValue),
    fieldType: FieldType.Boolean,
  },
  {
    match: (name, samples) => name.includes('date') && allSamplesMatch(samples, isDateLike),
    fieldType: FieldType.Date,
  },
  {
    match: (name, samples) =>
      (name.includes('time') || name.includes('timestamp')) && allSamplesMatch(samples, isDateLike),
    fieldType: FieldType.DateTime,
  },
  {
    match: (name) => name.includes('time') || name.includes('timestamp'),
    fieldType: FieldType.Time,
  },
  {
    match: (name, samples) => name.includes('year') && allSamplesMatch(samples, (value) => /^\d{4}$/.test(value)),
    fieldType: FieldType.Year,
  },
  {
    match: (name, samples) =>
      includesAny(name, ['amount', 'price', 'cost']) || allSamplesMatch(samples, (value) => CURRENCY_RE.test(value)),
    fieldType: FieldType.Currency,
  },
  {
    match: (name, samples) =>
      includesAny(name, ['percent', 'ratio']) || allSamplesMatch(samples, (value) => PERCENT_RE.test(value)),
    fieldType: FieldType.Percent,
  },
  {
    match: (_name, samples) => allSamplesMatch(samples, (value) => INTEGER_RE.test(value) || DECIMAL_RE.test(value)),
    fieldType: FieldType.Decimal,
  },
  {
    match: (_name, samples) => allSamplesMatch(samples, (value) => value.startsWith('{') || value.startsWith('[')),
    fieldType: FieldType.JSON,
  },
];

export const inferImportFieldType = (label: string, values: string[]): string => {
  const name = label.toLowerCase();
  const samples = values.filter(Boolean).slice(0, 20);

  if (samples.length === 0) {
    return FieldType.Text;
  }

  for (const rule of TYPE_INFERENCE_RULES) {
    if (rule.match(name, samples)) {
      return rule.fieldType;
    }
  }

  return FieldType.Text;
};

/** No column gets a default of its own: a default is only what the user types in the review */
export const inferImportDefaultValue = (_fieldType: string): string => '';
