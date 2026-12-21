import type { ImportColumnMapping, ImportPreview } from './ImportTypes';
import { MAX_FIELD_NAME_LENGTH, getFieldNameLengthError } from '../NewColumnModal.logic';

/** The longest title a column can have in an import: the same limit as a new field (its database name must fit) */
export const MAX_COLUMN_TITLE_LENGTH = MAX_FIELD_NAME_LENGTH;

/** The longest title a table can have: the same as the create-table dialog. The server caps the database name itself. */
export const MAX_TABLE_TITLE_LENGTH = 50;

/** The problem with a table title ('' when it can be used): empty, or over the table limit. */
export const validateTableTitle = (title: string): string => {
  if (!title.trim()) return 'Table title is required';
  if (title.trim().length > MAX_TABLE_TITLE_LENGTH) return `Too long: max ${MAX_TABLE_TITLE_LENGTH} characters`;
  return '';
};

/** The problem with a column title ('' when it can be used): empty, or too long. Every csv, xlsx and json column goes through this. */
export const validateColumnTitle = (title: string): string => {
  if (!title.trim()) return 'Column title is required';
  if (title.trim().length > MAX_COLUMN_TITLE_LENGTH) return `Too long: max ${MAX_COLUMN_TITLE_LENGTH} characters`;
  return getFieldNameLengthError(title);
};

/** The first problem among the columns that are included, naming the column, or '' when every title can be used */
export const findColumnTitleProblem = (
  preview: ImportPreview | null | undefined,
  mappings: Record<string, ImportColumnMapping>
): string => {
  for (const column of preview?.columns ?? []) {
    const mapping = mappings[column.key];
    if (mapping?.include === false) continue;
    const problem = validateColumnTitle(mapping?.sourceName ?? column.label);
    if (problem) return `${problem} (column "${column.label.slice(0, 40)}")`;
  }
  return '';
};
