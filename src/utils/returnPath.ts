// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Where to go after login. Only the export page uses it: an email links there, and login would otherwise always
// end at the workspace. Kept in sessionStorage because a forced logout on the way navigates to /login by itself.
const KEY = 'sb_return_path';
const ALLOWED = /^\/exports\/[0-9a-zA-Z-]+$/;

export const rememberReturnPath = (path: string): void => {
  try {
    if (ALLOWED.test(path)) sessionStorage.setItem(KEY, path);
  } catch { /* no storage: login ends at the workspace */ }
};

export const forgetReturnPath = (): void => {
  try {
    sessionStorage.removeItem(KEY);
  } catch { /* nothing was kept */ }
};

/** The remembered path, once; '/' when there is none */
export const takeReturnPath = (): string => {
  try {
    const path = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return path && ALLOWED.test(path) ? path : '/';
  } catch {
    return '/';
  }
};
