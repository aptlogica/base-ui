// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo } from 'react';
import type { ImportColumnMapping, ImportPreview } from './ImportTypes';
import { Dot } from 'lucide-react';
import { buildImportRowKey, stringifyImportCellValue } from './importCellValue';

type Props = {
  preview: ImportPreview;
  mappings: Record<string, ImportColumnMapping>;
  removeDuplicateRecords?: boolean;
  removeEmptyRows?: boolean;
  /**
   * Fill the height of the box the grid is in (the box must have a height), and scroll the rows inside it. The Single review
   * does not use it: its height is worked out from the window for its own layout.
   */
  fillHeight?: boolean;
  /** What the file is called in "total records in …" (default: CSV file) */
  sourceLabel?: string;
  /** Extra classes for a whole column (header and cells), e.g. to tint it */
  columnClassName?: (key: string) => string;
  /** Extra classes for a row, e.g. to tint it */
  rowClassName?: (row: Record<string, unknown>) => string;
  /** Shown between the heading and the grid, e.g. a legend */
  legend?: React.ReactNode;
};

export const ImportDataPreviewGrid: React.FC<Props> = ({
  preview,
  mappings,
  removeDuplicateRecords = false,
  removeEmptyRows = false,
  fillHeight = false,
  sourceLabel = 'CSV file',
  columnClassName,
  rowClassName,
  legend,
}) => {
  // A preview of a large file holds only its first rows but has counted the whole file for each combination of the two
  // row switches (see ImportPreview.cleaned): it shows that view. Otherwise the rows held are all the rows, and they are
  // cleaned here.
  const cleanedView = useMemo(() => {
    if (!preview.cleaned) return null;
    let key: 'both' | 'empty' | 'duplicates' | 'plain' = 'plain';
    if (removeEmptyRows) key = removeDuplicateRecords ? 'both' : 'empty';
    else if (removeDuplicateRecords) key = 'duplicates';
    return preview.cleaned[key];
  }, [preview.cleaned, removeDuplicateRecords, removeEmptyRows]);

  const filteredRows = useMemo(() => {
    if (cleanedView) return cleanedView.rows;
    const rows = preview.rows ?? [];
    const seen = new Set<string>();

    return rows.filter((row) => {
      const values = preview.columns.map((col) => stringifyImportCellValue(row[col.key]).trim());

      const isEmpty = values.every((v) => v === '');
      if (removeEmptyRows && isEmpty) return false;

      if (removeDuplicateRecords) {
        const signature = JSON.stringify(values);
        if (seen.has(signature)) return false;
        seen.add(signature);
      }
      return true;
    })
  }, [cleanedView, preview.rows, preview.columns, removeDuplicateRecords, removeEmptyRows]);

  const visibleColumns = useMemo(() => {
    return preview.columns.filter((c) => mappings[c.key]?.include !== false);
  }, [preview.columns, mappings]);

  const previewRows = useMemo(() => filteredRows.slice(0, 100), [filteredRows]);
  const totalRows = preview.totalRows ?? preview.rows.length;
  // How many rows the file has with the switches applied. A preview of a large file counted them over the whole file;
  // otherwise the rows held are all the rows.
  const cleaning = removeDuplicateRecords || removeEmptyRows;
  let filteredTotalRows = Math.max(filteredRows.length, totalRows);
  if (cleanedView) filteredTotalRows = cleanedView.count;
  else if (cleaning) filteredTotalRows = filteredRows.length;

  const formatCell = (value: unknown) => {
    const text = stringifyImportCellValue(value).trim();
    if (text.length <= 96) return text;
    return `${text.slice(0, 93)}...`;
  };

  return (
    <div className={fillHeight ? 'bg-card h-full flex flex-col min-h-0' : 'bg-card overflow-hidden h-full'}>
      <div className="mb-3 shrink-0">
        <div className="text-sm font-semibold text-primary">Data preview</div>
        <div className="text-xs text-secondary mt-1">
          Showing {previewRows.length.toLocaleString()} of {filteredTotalRows.toLocaleString()} rows <Dot className="h-8 w-8 inline-block" /> {totalRows.toLocaleString()} total records in {sourceLabel}.
        </div>
      </div>
      {legend}

      <div className={fillHeight ? 'border rounded-xl overflow-auto flex-1 min-h-0 max-h-[60vh] lg:max-h-none' : 'border rounded-xl overflow-auto lg:h-[calc(100vh-243px)] xl:h-[calc(100vh-280px)]'}>
        <table className="min-w-full table-fixed text-sm">
          <thead className="sticky top-0 bg-gray-100 border-b">
            <tr>
              {visibleColumns.map((col) => (
                <th key={col.key} className={`text-left px-4 py-3 font-medium text-secondary whitespace-nowrap ${columnClassName?.(col.key) ?? ''}`}>
                  <span className="block max-w-[130px] truncate" title={col.label}>
                    {mappings[col.key]?.sourceName || col.label}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {previewRows.map((row, rowIndex) => (
              <tr
                key={buildImportRowKey(row, visibleColumns, rowIndex)}
                className={`border-b last:border-b-0 px-4 py-3 h-11 ${rowClassName?.(row) ?? ''}`}>
                {visibleColumns.map((col) => (
                  <td key={col.key} className={`px-4 py-3 text-primary whitespace-nowrap ${columnClassName?.(col.key) ?? ''}`}>
                    <span className="block max-w-[130px] truncate" title={stringifyImportCellValue(row?.[col.key])}>
                      {formatCell(row?.[col.key])}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
            {previewRows.length === 0 && (
              <tr>
                <td className="px-3 py-6 text-secondary" colSpan={Math.max(1, visibleColumns.length)}>
                  No preview rows available.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
