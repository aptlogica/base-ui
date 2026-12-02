// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

/** A file directly in attachments/ with a name the importer accepts (the server's attachmentPathPattern) */
const ATTACHMENT_PATH = /^attachments\/[A-Za-z0-9_.-]{1,200}$/;

/** The files of a zip an attachment cell can name: the entries directly in attachments/ */
export const attachmentFilePaths = (names: string[]): Set<string> =>
  new Set(names.filter((name) => ATTACHMENT_PATH.test(name)));

/** The paths in a cell: the files of an attachment cell are joined with a pipe or a semicolon, as the server splits them */
const pathsOfCell = (cell: string): string[] =>
  cell
    .split(/[|;]/)
    .map((part) => part.trim())
    .filter(Boolean);

/**
 * True when a column holds attachments: it has a value, and every value names only files that are in the zip's attachments/
 * folder. This is the rule the server uses to make an attachment field, so the review shows the type the import would make
 * (it looks at the sample the type of every column is guessed from).
 */
export const isAttachmentColumn = (values: string[], paths?: ReadonlySet<string>): boolean => {
  if (!paths || paths.size === 0 || values.length === 0) return false;
  return values.every((value) => {
    const parts = pathsOfCell(value);
    return parts.length > 0 && parts.every((part) => paths.has(part));
  });
};
