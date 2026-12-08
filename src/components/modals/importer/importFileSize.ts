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

/** The biggest import, for every format (Sereni Base, Excel, JSON and CSV): the same 25 MB the server takes. A file or set of files over it is refused when it is chosen, before anything is read or uploaded. */
export const IMPORT_MAX_BYTES = 25 * 1024 * 1024;

/** The limit as the dialogs show it under the drop area: "max 25 MB" */
export const IMPORT_MAX_LABEL = `max ${IMPORT_MAX_BYTES >> 20} MB`;

const formatMb = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** What to tell the user when one file is over the limit, or '' when it fits */
export const importFileSizeProblem = (name: string, bytes: number): string =>
  bytes > IMPORT_MAX_BYTES ? `The file ${name} is ${formatMb(bytes)}, exceeding the maximum allowed import size of ${IMPORT_MAX_BYTES >> 20} MB. Please select a smaller file.` : '';

/** What to tell the user when several files together are over the limit, or '' when they fit */
export const importTotalSizeProblem = (bytes: number): string =>
  bytes > IMPORT_MAX_BYTES ? `These files total ${formatMb(bytes)}. An import may be at most ${IMPORT_MAX_BYTES >> 20} MB in all: choose fewer or smaller files.` : '';
