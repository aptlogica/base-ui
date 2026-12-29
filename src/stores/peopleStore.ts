// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Names of the people in records: who created or changed a record, and app users in user fields. A page of
// records asks for the same few people in hundreds of cells, so requests made close together become one call.

import { create } from 'zustand';
import { developerService } from '../service/developerService';
import type { Person } from '../types/developer';

const BATCH_WAIT_MS = 20;
const MAX_REFS_PER_CALL = 500; // the server's limit
const FRESH_MS = 5 * 60 * 1000;

interface KnownPerson {
  /** null: nobody has this ID (any more) */
  person: Person | null;
  readAt: number;
}

interface PeopleState {
  /** By "<base ID>|<stored reference>" */
  people: Record<string, KnownPerson>;
  /** Asks for the people not known yet */
  load: (baseId: string, refs: string[]) => void;
  /** Adds people read elsewhere, so picking one shows the name at once */
  remember: (baseId: string, people: Person[]) => void;
  clear: () => void;
}

export const personKey = (baseId: string, ref: string) => `${baseId}|${ref}`;

const waiting = new Map<string, Set<string>>(); // base ID -> references for the next call
const asked = new Set<string>(); // keys on their way, so a cell drawn again does not ask again

export const usePeopleStore = create<PeopleState>((set, get) => {
  const add = (baseId: string, entries: [string, Person | null][]) => {
    const readAt = Date.now();
    set((s) => ({
      people: { ...s.people, ...Object.fromEntries(entries.map(([ref, person]) => [personKey(baseId, ref), { person, readAt }])) },
    }));
  };

  const read = async (baseId: string, refs: string[]) => {
    try {
      const found = new Map((await developerService.lookupPeople(baseId, refs)).map((p) => [p.ref, p]));
      add(baseId, refs.map((ref) => [ref, found.get(ref) ?? null]));
    } catch {
      // The cells keep their fallback text; the next one drawn asks again
    } finally {
      refs.forEach((ref) => asked.delete(personKey(baseId, ref)));
    }
  };

  const send = (baseId: string) => {
    const refs = [...(waiting.get(baseId) ?? [])];
    waiting.delete(baseId);
    for (let i = 0; i < refs.length; i += MAX_REFS_PER_CALL) void read(baseId, refs.slice(i, i + MAX_REFS_PER_CALL));
  };

  return {
    people: {},
    load: (baseId, refs) => {
      if (!baseId) return;
      for (const ref of refs) {
        const key = personKey(baseId, ref);
        const known = get().people[key];
        if (!ref || asked.has(key) || (known && Date.now() - known.readAt < FRESH_MS)) continue;
        asked.add(key);
        if (!waiting.has(baseId)) {
          waiting.set(baseId, new Set());
          setTimeout(() => send(baseId), BATCH_WAIT_MS);
        }
        waiting.get(baseId)?.add(ref);
      }
    },
    remember: (baseId, people) => add(baseId, people.map((p) => [p.ref, p])),
    clear: () => {
      waiting.clear();
      asked.clear();
      set({ people: {} });
    },
  };
});
