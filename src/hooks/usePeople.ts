// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

import { useEffect, useMemo, useState } from 'react';
import { developerService } from '../service/developerService';
import { useNavigationStore } from '../stores/navigationStore';
import { personKey, usePeopleStore } from '../stores/peopleStore';
import type { Person } from '../types/developer';
import { canBePerson, personName, refsOf } from '../utils/people';

/**
 * The people behind stored references, by reference: null for one who doesn't exist (any more), missing while
 * they are read or when they can't be read.
 */
export const usePeople = (refs: string[]): Record<string, Person | null> => {
  const baseId = useNavigationStore((s) => s.selectedBaseId) ?? '';
  const people = usePeopleStore((s) => s.people);
  const load = usePeopleStore((s) => s.load);
  const wanted = [...new Set(refs.filter(canBePerson))].join(',');

  useEffect(() => {
    if (baseId && wanted) load(baseId, wanted.split(','));
  }, [baseId, wanted, load]);

  return useMemo(() => {
    const out: Record<string, Person | null> = {};
    for (const ref of wanted ? wanted.split(',') : []) {
      const known = people[personKey(baseId, ref)];
      if (known) out[ref] = known.person;
    }
    return out;
  }, [baseId, wanted, people]);
};

/**
 * Names by stored reference: the ones already known (SereniBase users), and the looked-up names of the people in
 * the values the first don't cover. For lists that show or search names as text.
 */
export const usePeopleNames = (values: unknown[], known: Record<string, string>): Record<string, string> => {
  const people = usePeople(values.flatMap(refsOf).filter((ref) => !known[ref]));
  return useMemo(() => {
    const names = { ...known };
    for (const [ref, person] of Object.entries(people)) names[ref] = personName(ref, person);
    return names;
  }, [known, people]);
};

const SEARCH_WAIT_MS = 300;

/** Pages of the app users who can be picked for a record; nothing is asked for while enabled is false */
export const useAppUserSearch = (search: string, enabled: boolean) => {
  const baseId = useNavigationStore((s) => s.selectedBaseId) ?? '';
  const remember = usePeopleStore((s) => s.remember);
  const [users, setUsers] = useState<Person[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setPage(1), [search, baseId, enabled]);

  useEffect(() => {
    if (!enabled || !baseId) return undefined;
    let current = true;
    setLoading(true);
    const timer = setTimeout(() => {
      developerService
        .searchPeople(baseId, search.trim(), page)
        .then((res) => {
          if (!current) return;
          remember(baseId, res.items);
          setUsers((before) => {
            if (page === 1) return res.items;
            const had = new Set(before.map((u) => u.ref));
            return [...before, ...res.items.filter((u) => !had.has(u.ref))];
          });
          setHasMore(res.has_more);
          setError(null);
        })
        .catch((err: Error) => {
          if (current) setError(err.message);
        })
        .finally(() => {
          if (current) setLoading(false);
        });
    }, search.trim() ? SEARCH_WAIT_MS : 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [baseId, search, page, enabled, remember]);

  return { users, hasMore, loading, error, loadMore: () => setPage((p) => p + 1) };
};
