export type ImportColumnMapping = {
  sourceName: string;
  include: boolean;
  fieldType: string;
  defaultValue: string;
};

export type ImportColumnPayload = {
  column_name: string;
  title: string;
  uidt: string;
  meta: Record<string, unknown>;
};

export type ImportPreviewColumn = {
  key: string;
  label: string;
  sampleValue?: string;
  inferredFieldType?: string;
  inferredDefaultValue?: string;
};

/** Which cleaning switches a cleaned view of the rows is for: remove empty rows, remove duplicate records */
export type ImportCleanedKey = 'plain' | 'empty' | 'duplicates' | 'both';

/** The rows a file would have with some cleaning switches on: its first rows, and how many it has in all */
export type ImportCleanedView = {
  rows: Array<Record<string, unknown>>;
  count: number;
};

export type ImportPreview = {
  columns: ImportPreviewColumn[];
  rows: Array<Record<string, unknown>>;
  totalRows?: number;
  /**
   * Set when the preview holds only the first rows of a large file read in pieces: the whole file was still counted for
   * each combination of "remove empty rows" and "remove duplicate records", so the grid can show what they would leave
   * without holding every row. Without it, the rows held are all the rows and the grid cleans them itself.
   */
  cleaned?: Record<ImportCleanedKey, ImportCleanedView>;
};

/** The cleaning switches the server takes (Single and Multiple CSV) */
export type ImportSettingsPayload = {
  remove_duplicate_records: boolean;
  trim_extra_spaces: boolean;
  remove_empty_rows: boolean;
};

export type ImportPayload = {
  settings: ImportSettingsPayload;
  columns: ImportColumnPayload[];
};


/** What the review of a Multiple CSV import sends: the columns to import and the cleaning switches of each file, by file name */
export type ImportCsvConfig = {
  tables: Record<string, { columns: ImportColumnPayload[]; settings: ImportSettingsPayload }>;
};
