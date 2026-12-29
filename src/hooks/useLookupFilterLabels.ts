// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { fetchLookupSourceColumn } from './useLookupSourceColumn';
import { normalizeFieldType } from '../utils/fieldType';
import { getDisplayDecimals, lookupLabels } from '../utils/filterUtils';
import { formatDate } from '../components/common/Fields/lookupRenderers';
import { useGetTenantUsers } from './useApi';
import { useNavigationStore } from '../stores/navigationStore';
import { usePeopleStore } from '../stores/peopleStore';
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

const isUserType = (type: string | null) => type === 'user' || type === 'createdBy' || type === 'lastModifiedBy';

// The texts the lookup cell shows, so a filter compares what the user sees. undefined when the stored values are compared.
const buildResolver = (type: string | null, source: Record<string, any>, userNames: Record<string, string>) => {
  const decimals = getDisplayDecimals({ ...source, type: normalizeFieldType(String(source.uidt || source.type || 'text')) });
  if (decimals !== null) {
    return (cell: unknown) =>
      lookupLabels(cell).map(text => {
        const n = Number(text);
        return text.trim() === '' || Number.isNaN(n) ? text : n.toFixed(decimals);
      });
  }
  if (type === 'date' || type === 'datetime') {
    return (cell: unknown) => lookupLabels(cell).map(text => formatDate(text, source));
  }
  if (type === 'percent') {
    return (cell: unknown) =>
      lookupLabels(cell).map(text => {
        const n = Number.parseFloat(text);
        return Number.isNaN(n) ? text : `${n}%`;
      });
  }
  if (isUserType(type)) {
    return (cell: unknown) =>
      lookupLabels(cell).flatMap(text => text.split(',').map(part => part.trim()).filter(Boolean).map(id => userNames[id] || id));
  }
  return undefined;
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

  // the field type each used lookup shows
  const sourceTypes = results.map(r => {
    const source = r.data as Record<string, any> | null | undefined;
    return source ? normalizeFieldType(String(source.uidt || source.type || 'text')) : null;
  });
  const needsUsers = sourceTypes.some(isUserType);
  const { data: tenantUsers } = useGetTenantUsers({ enabled: needsUsers, staleTime: 5 * 60 * 1000, refetchOnMount: false });
  // The app users the lookup cells looked up already
  const baseId = useNavigationStore(s => s.selectedBaseId) ?? '';
  const people = usePeopleStore(s => s.people);
  const userNames = useMemo(() => {
    const names: Record<string, string> = {};
    for (const [key, { person }] of Object.entries(people)) {
      if (person && key.startsWith(`${baseId}|`)) names[person.ref] = person.name;
    }
    if (!Array.isArray(tenantUsers)) return names;
    for (const user of tenantUsers as any[]) {
      const id = user?.id ? String(user.id) : '';
      if (!id) continue;
      names[id] = user.display_name || `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email || id;
    }
    return names;
  }, [tenantUsers, people, baseId]);

  return useMemo(() => {
    const out: LinkLabelResolvers = {};
    used.forEach(({ column }, index) => {
      const source = results[index]?.data as Record<string, any> | null | undefined;
      if (!source) return;
      const type = sourceTypes[index];
      const key = String(column.key || column.column_name);
      const resolver = buildResolver(type, source, userNames);
      if (resolver) out[key] = resolver;
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [used, signature, userNames]);
};
