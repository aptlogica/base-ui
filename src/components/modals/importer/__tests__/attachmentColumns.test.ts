// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { describe, it, expect } from 'vitest';
import { attachmentFilePaths, isAttachmentColumn } from '../attachmentColumns';
import { buildJsonPreview } from '../importJsonPreview';
import { buildSheetPreview } from '../importExcelPreview';
import { buildInitialMappings } from '../importPreviewBuilder';
import { buildFieldMeta } from '../importPayload';
import { getAllowedImportFieldOptions } from '../importFieldConfig';

const paths = attachmentFilePaths(['attachments/a1_x.pdf', 'attachments/a2_y.png', 'attachments/sub/z.png', 'data.csv', 'attachments/bad name.png']);

describe('attachmentFilePaths', () => {
  it('keeps only the files directly in attachments/ with a name the importer accepts', () => {
    expect([...paths].sort()).toEqual(['attachments/a1_x.pdf', 'attachments/a2_y.png']);
  });
});

describe('isAttachmentColumn', () => {
  it('is true when every value names only files of the zip, joined with a pipe or a semicolon', () => {
    expect(isAttachmentColumn(['attachments/a1_x.pdf', 'attachments/a2_y.png|attachments/a1_x.pdf', 'attachments/a1_x.pdf; attachments/a2_y.png'], paths)).toBe(true);
  });
  it('is false for a file that is not in the zip, a value that is not a path, no values, or no zip', () => {
    expect(isAttachmentColumn(['attachments/missing.png'], paths)).toBe(false);
    expect(isAttachmentColumn(['attachments/a1_x.pdf', 'hello'], paths)).toBe(false);
    expect(isAttachmentColumn([], paths)).toBe(false);
    expect(isAttachmentColumn(['attachments/a1_x.pdf'], undefined)).toBe(false);
    expect(isAttachmentColumn(['attachments/a1_x.pdf'], new Set())).toBe(false);
  });
});

describe('the preview of a zip types an attachment column as Attachment', () => {
  it('json', () => {
    const text = JSON.stringify([{ name: 'Ana', file: ['attachments/a1_x.pdf'] }, { name: 'Bob', file: ['attachments/a2_y.png', 'attachments/a1_x.pdf'] }]);
    const preview = buildJsonPreview(text, 'a.json', paths);
    expect(preview.columns.find((c) => c.label === 'file')?.inferredFieldType).toBe('attachment');
    expect(preview.columns.find((c) => c.label === 'name')?.inferredFieldType).toBe('text');
    expect(buildInitialMappings(preview).file.fieldType).toBe('attachment');
  });

  it('excel', () => {
    const preview = buildSheetPreview([['name', 'file'], ['Ana', 'attachments/a1_x.pdf'], ['Bob', 'attachments/a2_y.png']], paths);
    expect(preview?.columns.find((c) => c.label === 'file')?.inferredFieldType).toBe('attachment');
  });

  it('without a zip the same values stay text', () => {
    const preview = buildSheetPreview([['name', 'file'], ['Ana', 'attachments/a1_x.pdf']]);
    expect(preview?.columns.find((c) => c.label === 'file')?.inferredFieldType).toBe('text');
  });
});

describe('the Attachment type in the review', () => {
  it('is offered only when asked for, and keeps its type and no default value in the payload', () => {
    expect(getAllowedImportFieldOptions().some((o) => o.key === 'attachment')).toBe(false);
    expect(getAllowedImportFieldOptions(true).some((o) => o.key === 'attachment')).toBe(true);
    expect(buildFieldMeta('attachment', 'anything')).toEqual({});
  });
});
