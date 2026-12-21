// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { getTableByIdService } from '../service/clientService';
import { linkItems, resolveLinkRowId } from '../utils/linkValues';
import { getLinkDisplayColumn, getRecordLabel } from '../utils/recordLabel';
import type { LinkLabelResolvers } from '../utils/filterUtils';
import { useLookupFilterLabels } from './useLookupFilterLabels';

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

// A part of a key as text; a part that is itself an object is written as JSON, not as "[object Object]"
const keyPart = (part: unknown): string => {
  if (typeof part === 'string') return part;
  if (typeof part === 'number' || typeof part === 'boolean' || typeof part === 'bigint') return String(part);
  if (part === null || part === undefined) return '';
  return JSON.stringify(part) ?? '';
};

// The text of a linked row that is not in the linked table (yet): its key, a composite key as its parts joined
const keyLabel = (item: unknown): string => {
  if (item !== null && typeof item === 'object') return Object.values(item).map(keyPart).join(' / ');
  return keyPart(item);
};

/**
 * What a table view's filter needs to compare a link field: the text of each linked row. A link cell only holds the keys
 * of the linked rows, so the records of the linked table are read (the same query the link field uses, so they are
 * usually cached) and each row is named by the display column of the link.
 *
 * Only the links that a filter uses are read. Returns one resolver per link field, by the key of its column. The
 * resolvers for a lookup of a decimal or currency column (the numbers as shown) come with them, so every view that
 * filters with these resolvers compares a lookup the way it is shown.
 */
export const useLinkFilterLabels = (columns: any[], filters: Array<{ column?: string }>): LinkLabelResolvers => {
  const links = useLinkResolvers(columns, filters);
  const lookups = useLookupFilterLabels(columns, filters);
  return useMemo(() => ({ ...links, ...lookups }), [links, lookups]);
};

const useLinkResolvers = (columns: any[], filters: Array<{ column?: string }>): LinkLabelResolvers => {
  // the columns the filters name; a string, so the work below is redone only when the filters really change
  const wantedKey = (filters || []).map(f => String(f?.column ?? '')).join('\u0000');
  // the link fields that a filter uses
  const used = useMemo(() => {
    const wanted = new Set(wantedKey.split('\u0000'));
    return (columns || [])
      .filter(c => String(c?.type ?? c?.uidt) === 'links' && (wanted.has(String(c.key)) || wanted.has(String(c.id)) || wanted.has(String(c.title)) || wanted.has(String(c.column_name))))
      .map(c => ({ column: c, meta: parseMeta(c.config ?? c.meta) }))
      .filter(x => x.meta?.relation?.with);
  }, [columns, wantedKey]);

  const results = useQueries({
    queries: used.map(({ meta }) => {
      const tableId = String(meta.relation.with);
      return {
        queryKey: ['tables', tableId],
        queryFn: () => getTableByIdService(tableId),
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        refetchOnMount: false,
      };
    }),
  });

  // a new object only when a linked table has loaded or changed
  const signature = results.map(r => r.dataUpdatedAt).join('|');
  return useMemo(() => {
    const out: LinkLabelResolvers = {};
    used.forEach(({ column, meta }, index) => {
      const payload = results[index]?.data as { data?: { records?: any[]; columns?: any[] }; records?: any[]; columns?: any[] } | undefined;
      const records: any[] = payload?.data?.records ?? payload?.records ?? [];
      const linkedColumns = payload?.data?.columns ?? payload?.columns;
      const display = getLinkDisplayColumn(meta, linkedColumns);
      const byId = new Map<string, any>(records.map(r => [String(r.id), r]));
      out[String(column.key || column.column_name)] = (cell: unknown) =>
        linkItems(cell).map(item => {
          const rowId = resolveLinkRowId(item, records);
          const record = rowId === undefined ? undefined : byId.get(rowId);
          return record ? getRecordLabel(record, display) : keyLabel(item);
        });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [used, signature]);
};
