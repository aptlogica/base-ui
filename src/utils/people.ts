// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// How records store people: a SereniBase user as the plain ID, an app user and an API key with a mark in front

import type { Person } from '../types/developer';

export const APP_USER_MARK = 'app_user:';
export const API_KEY_MARK = 'api_key:';

/** Who a user field accepts (its userSource setting) */
export type UserSource = 'serenibase' | 'app' | 'both';

export const userSourceOf = (config: Record<string, unknown> | null | undefined): UserSource => {
  const source = config?.userSource;
  return source === 'app' || source === 'both' ? source : 'serenibase';
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether the server can know somebody by this reference */
export const canBePerson = (ref: string): boolean => UUID.test(ref.replace(APP_USER_MARK, '').replace(API_KEY_MARK, ''));

/** "App user", "API key" or nothing for a SereniBase user, to tell people with the same name apart */
export const personKind = (ref: string): string => {
  if (ref.startsWith(APP_USER_MARK)) return 'App user';
  if (ref.startsWith(API_KEY_MARK)) return 'API key';
  return '';
};

/** The name to show for a reference; person is undefined while it is not known */
export const personName = (ref: string, person: Person | null | undefined): string => {
  if (person) return person.name;
  if (person === null) return ref.startsWith(API_KEY_MARK) ? 'Deleted API key' : 'Unknown user';
  return personKind(ref) || 'User';
};

/** The references in a cell: one, several joined with commas, or a list */
export const refsOf = (value: unknown): string[] => {
  const parts = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  return parts.filter((p): p is string => typeof p === 'string').map((p) => p.trim()).filter(Boolean);
};
