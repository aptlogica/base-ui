// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { fetchLookupSourceColumn } from './useLookupSourceColumn';
import { normalizeFieldType } from '../utils/fieldType';

const parseMeta = (meta: unknown): Record<string, any> => {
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

// How a lookup is filtered, by the type of the field it shows: the filter of such a lookup is the filter of that field
// (a date range picker, a number, the options of a multi-select, a user picker), with a match on any value the lookup
// holds. `uidt` is the type of the filter control; `lookupType` is kept on the condition so a row is matched the same way.
const LOOKUP_FILTER_TYPES: Record<string, { uidt: string; lookupType: string }> = {
  date: { uidt: 'date', lookupType: 'date' },
  percent: { uidt: 'percent', lookupType: 'percent' },
  time: { uidt: 'time', lookupType: 'time' },
  multiSelect: { uidt: 'multiSelect', lookupType: 'multiSelect' },
  user: { uidt: 'user', lookupType: 'user' },
  createdBy: { uidt: 'user', lookupType: 'user' },
  lastModifiedBy: { uidt: 'user', lookupType: 'user' },
  // a json lookup is typed as text (it compares the json text); a lookup of an attachment or a date time is typed as
  // that field, which the view filter hides (as it hides an attachment or a date time field)
  json: { uidt: 'text', lookupType: 'json' },
  attachment: { uidt: 'attachment', lookupType: '' },
  datetime: { uidt: 'datetime', lookupType: '' },
};

/**
 * The columns of a filter, where a lookup that shows a date, time, percent, multi-select or user field gets the
 * filter control of that field, and a lookup that shows a JSON field is filtered by its JSON text, and one that shows an
 * attachment or a date time is typed as that field, so the view filter hides it. The type lives on the source column of the lookup, read with the same query the lookup cell uses
 * (so it is usually cached). Every other column, and a lookup whose source is not known yet, is returned as it is.
 */
export const useLookupFilterColumns = <T extends Record<string, any>>(columns: T[]): T[] => {
  const lookups = useMemo(
    () =>
      (columns || [])
        .map((column, index) => ({
          index,
          lookupColumnId: String(column?.uidt ?? column?.type) === 'lookup'
            ? (parseMeta(column.config ?? column.meta).lookup_column_id as string | undefined)
            : undefined,
        }))
        .filter(x => x.lookupColumnId),
    [columns]
  );

  const results = useQueries({
    queries: lookups.map(({ lookupColumnId }) => ({
      queryKey: ['lookupSourceColumn', lookupColumnId],
      queryFn: () => fetchLookupSourceColumn(lookupColumnId),
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
    })),
  });

  const signature = results.map(r => r.dataUpdatedAt).join('|');
  return useMemo(() => {
    const out = [...(columns || [])];
    lookups.forEach(({ index }, i) => {
      const source = results[i]?.data as Record<string, any> | null | undefined;
      if (!source) return;
      const type = normalizeFieldType(String(source.uidt || source.type || 'text'));
      const mapped = LOOKUP_FILTER_TYPES[type];
      if (!mapped) return;
      // the options and settings of the shown field, which its control needs
      const config = { ...parseMeta(source.meta), ...parseMeta(source.config) };
      out[index] = mapped.lookupType
        ? { ...out[index], uidt: mapped.uidt, lookupType: mapped.lookupType, config, options: config.options ?? source.options }
        : { ...out[index], uidt: mapped.uidt };
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns, lookups, signature]);
};
