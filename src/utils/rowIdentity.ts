// Records are identified by the table's primary key, not by a hard-coded `id` column. The backend returns a
// `row_key` string on every record: the key value for a single-column key, an opaque string for a composite one.

type RowLike = { row_key?: unknown; id?: unknown; _meta?: { row_key?: unknown; id?: unknown } | null } | null | undefined;

const present = (value: unknown): boolean => value !== undefined && value !== null && value !== '';

/** The identity of a data row: its `row_key`, falling back to `id`, or '' when neither exists. */
export const getRowKey = (record: RowLike | Record<string, unknown>): string => {
  const r = record as RowLike;
  if (!r) return '';
  return String(r.row_key ?? r.id ?? '');
};

/** Like getRowKey but also checks the `_meta` of normalized/event-like records. */
export const getRowKeyDeep = (record: RowLike | Record<string, unknown>): string => {
  const r = record as RowLike;
  if (!r) return '';
  if (present(r.row_key)) return String(r.row_key);
  if (present(r._meta?.row_key)) return String(r._meta?.row_key);
  if (present(r._meta?.id)) return String(r._meta?.id);
  return getRowKey(r);
};

/** True when two records are the same row. */
export const isSameRow = (a: RowLike | Record<string, unknown>, b: RowLike | Record<string, unknown>): boolean => {
  const ka = getRowKey(a);
  return ka !== '' && ka === getRowKey(b);
};

/** Row keys of many records (empty keys dropped). */
export const getRowKeys = (records: ReadonlyArray<RowLike | Record<string, unknown>> | null | undefined): string[] =>
  (records ?? []).map(getRowKey).filter(k => k !== '');

/**
 * The row key in a create/update/upsert response, wherever the API nests it; '' when absent. After an update the
 * key may have changed (the key column was edited), so callers should adopt this value for selection and state.
 */
export const extractRowKey = (response: unknown): string => {
  const r = response as any;
  const found =
    r?.row_key ??
    r?.data?.row_key ??
    r?.data?.record?.row_key ??
    r?.data?.rows?.[0]?.record?.row_key ??
    r?.data?.rows?.[0]?.row_key ??
    r?.record?.row_key;
  return found === undefined || found === null ? '' : String(found);
};

/** A stable index in [0, size) for a row key, e.g. to pick a colour: numeric keys use their value, others a hash. */
export const rowKeyToIndex = (key: string, size: number): number => {
  if (size <= 0) return 0;
  if (/^\d+$/.test(key)) return Number(key) % size;
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + (key.codePointAt(i) ?? 0)) >>> 0;
  return hash % size;
};
