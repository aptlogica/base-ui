// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

/**
 * The size of a file in KB, whatever its size: "0.4 KB", "39.2 KB", "3,881 KB". Under 100 KB it has one decimal, so a small
 * file never shows as "0.0 MB"; from 100 KB it is a whole number, with thousands separators.
 */
export const formatFileSizeKb = (bytes: number): string => {
  const kb = Math.max(0, bytes) / 1024;
  if (kb < 100) return `${kb.toFixed(1)} KB`;
  return `${Math.round(kb).toLocaleString('en-US')} KB`;
};
