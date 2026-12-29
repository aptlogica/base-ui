// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { IMPORT_MAX_BYTES } from './importFileSize';

const ATTACHMENT_DIR = 'attachments/';

/** True for a zip that is over the import limit and so can only be imported with its attachment files left out */
export const isOversizedZip = (file: File | null): boolean =>
  !!file && file.name.toLowerCase().endsWith('.zip') && file.size > IMPORT_MAX_BYTES;

/**
 * A copy of a zip without its attachments/ folder, for a large file imported with "Import attachment" off. Everything else
 * (base.sbase.json, the table files) is kept as it is. The result is returned even when it is still over the limit, so the
 * caller can tell the user.
 */
export async function stripAttachments(file: File): Promise<File> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(file);
  for (const name of Object.keys(zip.files)) {
    if (name.toLowerCase().startsWith(ATTACHMENT_DIR)) zip.remove(name);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return new File([blob], file.name, { type: 'application/zip' });
}
