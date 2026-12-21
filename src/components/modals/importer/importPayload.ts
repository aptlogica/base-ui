// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { ImportColumnMapping, ImportColumnPayload, ImportPayload, ImportPreview, ImportSettingsPayload } from './ImportTypes';
import type { ImportCleanupOptionsState } from './ImportCleanupOptions';
import { getImportFieldMeta, normalizeImportFieldType } from './importFieldConfig';
import { avoidSystemColumnTitle } from './importPreviewBuilder';

export const normalizeDefaultValue = (fieldType: string, value: string): string => {
  const normalizedType = normalizeImportFieldType(fieldType);

  // nothing typed is no default: nothing is stored
  if (value === '') return '';

  if (normalizedType === 'boolean') {
    return value === 'true' || value === '1' || value.toLowerCase() === 'yes' ? 'true' : 'false';
  }

  if (normalizedType === 'rating') {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? String(Math.max(0, Math.min(parsed, 5))) : '';
  }

  return value;
};

export const buildFieldMeta = (fieldType: string, defaultValue: string): Record<string, unknown> => {
  const normalizedType = normalizeImportFieldType(fieldType);
  const baseMeta = { ...getImportFieldMeta(normalizedType) };

  // an attachment column names files of the zip: it has no default value
  if (normalizedType === 'attachment') return baseMeta;

  if (normalizedType === 'boolean') {
    // only a default the user set is stored (true or false)
    return defaultValue === '' ? baseMeta : { ...baseMeta, defaultValue: defaultValue === 'true' };
  }

  if (normalizedType === 'rating') {
    const parsed = Number.parseInt(defaultValue, 10);
    const ratingDefault = Number.isFinite(parsed) ? Math.max(0, Math.min(parsed, 5)) : 0;
    // The backend only reads defaultValue; 0 (or nothing typed) means no default, and nothing is stored
    return ratingDefault > 0 ? { ...baseMeta, ratingDefault, defaultValue: ratingDefault } : baseMeta;
  }

  // Add default value to meta for all other field types
  if (defaultValue) {
    return {
      ...baseMeta,
      defaultValue,
    };
  }

  return baseMeta;
};


/**
 * The columns of an import as the server wants them: only the columns that are included (a column that is not in the list
 * is not imported), each with its title, type and the settings of its field. The Single CSV review and the Multiple CSV
 * review both build their request from this.
 */
export const buildImportColumns = (
  preview: ImportPreview | null | undefined,
  mappings: Record<string, ImportColumnMapping>
): ImportColumnPayload[] => {
  const includedColumns = preview?.columns.filter((column) => mappings[column.key]?.include !== false) || [];

  return includedColumns.map((column) => {
    const mapping = mappings[column.key];
    const fieldType = normalizeImportFieldType(mapping?.fieldType || 'text');
    return {
      column_name: column.label,
      title: avoidSystemColumnTitle(mapping?.sourceName || column.label),
      uidt: fieldType,
      meta: buildFieldMeta(fieldType, normalizeDefaultValue(fieldType, mapping?.defaultValue || '')),
    };
  });
};

/** The cleaning switches as the server wants them (the Single and the Multiple CSV import send the same three) */
export const buildCleanupSettings = (cleanup: ImportCleanupOptionsState): ImportSettingsPayload => ({
  remove_duplicate_records: cleanup.removeDuplicateRecords,
  trim_extra_spaces: cleanup.trimExtraSpaces,
  remove_empty_rows: cleanup.removeEmptyRows,
});

/** The config of the Single CSV import: the cleaning switches and the included columns */
export const buildImportPayload = (
  preview: ImportPreview | null | undefined,
  mappings: Record<string, ImportColumnMapping>,
  cleanup: ImportCleanupOptionsState
): ImportPayload => ({
  settings: buildCleanupSettings(cleanup),
  columns: buildImportColumns(preview, mappings),
});
