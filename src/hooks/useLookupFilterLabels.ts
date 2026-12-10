// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { fetchLookupSourceColumn } from './useLookupSourceColumn';
import { normalizeFieldType } from '../utils/fieldType';
import { getDisplayDecimals, lookupLabels } from '../utils/filterUtils';
import type { LinkLabelResolvers } from '../utils/filterUtils';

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

/**
 * What a table view's filter needs to compare a lookup of a decimal or currency column: the numbers as the lookup
 * shows them (73.09 in a one-decimal column is "73.1"). The precision lives on the source column of the lookup, so it
 * is read (the same query the lookup cell uses, so it is usually cached).
 *
 * Only the lookups that a filter uses are read. Returns one resolver per such lookup, by the key of its column; a
 * lookup of any other type has none and is compared by its stored values.
 */
export const useLookupFilterLabels = (columns: any[], filters: Array<{ column?: string }>): LinkLabelResolvers => {
  const wantedKey = (filters || []).map(f => String(f?.column ?? '')).join('\u0000');
  const used = useMemo(() => {
    const wanted = new Set(wantedKey.split('\u0000'));
    return (columns || [])
      .filter(c => String(c?.type ?? c?.uidt) === 'lookup' && [c.key, c.id, c.title, c.column_name].some(v => v != null && wanted.has(String(v))))
      .map(c => ({ column: c, lookupColumnId: parseMeta(c.config ?? c.meta).lookup_column_id as string | undefined }))
      .filter(x => x.lookupColumnId);
  }, [columns, wantedKey]);

  const results = useQueries({
    queries: used.map(({ lookupColumnId }) => ({
      queryKey: ['lookupSourceColumn', lookupColumnId],
      queryFn: () => fetchLookupSourceColumn(lookupColumnId),
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
    })),
  });

  const signature = results.map(r => r.dataUpdatedAt).join('|');
  return useMemo(() => {
    const out: LinkLabelResolvers = {};
    used.forEach(({ column }, index) => {
      const source = results[index]?.data as Record<string, any> | null | undefined;
      const decimals = source ? getDisplayDecimals({ ...source, type: normalizeFieldType(String(source.uidt || source.type || 'text')) }) : null;
      if (decimals === null) return;
      out[String(column.key || column.column_name)] = (cell: unknown) =>
        lookupLabels(cell).map(text => {
          const n = Number(text);
          return text.trim() === '' || Number.isNaN(n) ? text : n.toFixed(decimals);
        });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [used, signature]);
};
