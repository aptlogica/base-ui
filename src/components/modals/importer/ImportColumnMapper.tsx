// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo } from 'react';
import type { ImportColumnMapping, ImportPreview } from './ImportTypes';
import { getFieldTypeIconComponent } from '../../../types/fieldTypes';
import AdvancedDropdown from '../../common/dropdown/AdvancedDropdown';
import { DefaultValueEditor } from './DefaultValueEditor';
import { getAllowedImportFieldOptions } from './importFieldConfig';
import { getSingleDropdownValue } from './importDropdownValue';
import { MAX_COLUMN_TITLE_LENGTH, validateColumnTitle } from './importColumnTitle';

type Props = {
  preview: ImportPreview;
  mappings: Record<string, ImportColumnMapping>;
  onChange: (key: string, patch: Partial<ImportColumnMapping>) => void;
  /** Offer the Attachment type (a review of a zip, whose attachments/ folder holds the files) */
  allowAttachment?: boolean;
};

export const ImportColumnMapper: React.FC<Props> = ({ preview, mappings, onChange, allowAttachment = false }) => {
  const columns = preview.columns;
  const includedCount = columns.filter((col) => mappings[col.key]?.include !== false).length;
  const rowTemplate = 'grid-cols-[20px_minmax(0,0.85fr)_minmax(0,1.6fr)_minmax(0,0.85fr)_minmax(0,0.85fr)] items-center';
  const fieldTypeOptions = useMemo(
    () =>
      getAllowedImportFieldOptions(allowAttachment).map((ft) => ({
        label: ft.label,
        value: String(ft.key),
        icon: getFieldTypeIconComponent(String(ft.key), 'w-4 h-4 text-gray-400'),
      })),
    [allowAttachment]
  );

  return (
    <div className="overflow-hidden flex flex-col lg:flex-1 lg:min-h-0">
      <div className="flex items-center justify-start flex-wrap gap-4 py-4 shrink-0">
        <div className="text-sm font-semibold text-primary">Configure Columns</div>
        <div className="inline-flex items-center rounded-full bg-gray-100 px-3 py-1 text-xs text-secondary">
          {columns.length} columns detected &bull; {includedCount} columns selected for import
        </div>
      </div>

      <div className={`grid gap-3 border-t border-x ${rowTemplate} text-xs text-secondary p-3 bg-gray-100 rounded-tl-xl rounded-tr-xl shrink-0`}>
        <div aria-hidden="true" />
        <div className="font-medium">Column Name</div>
        <div className="font-medium">Column Title</div>
        <div className="font-medium">Column Type</div>
        <div className="font-medium">Default Value</div>
      </div>

      <div className="bg-card border overflow-x-auto overflow-y-visible lg:flex-1 lg:min-h-0 lg:overflow-auto rounded-bl-xl rounded-br-xl">
        {columns.map((col) => {
          const key = col.key;
          const m = mappings[key];
          const include = m?.include !== false;
          const fieldType = m?.fieldType || 'text';
          const defaultValue = m?.defaultValue || '';
          const title = m?.sourceName ?? col.label;
          const titleError = include ? validateColumnTitle(title) : '';

          return (
            <div
              key={key}
              className={`grid ${rowTemplate} gap-3 items-start p-3 border-b last:border-b-0`}
            >
              <div className="h-6 w-6 inline-flex items-center justify-center">
                <input
                  type="checkbox"
                  checked={include}
                  onChange={() => onChange(key, { include: !include })}
                  className="checkbox-primary-brand"
                  aria-label={include ? `Exclude ${col.label}` : `Include ${col.label}`}
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="text-sm text-primary truncate font-medium" title={col.label}>
                  {col.label}
                </div>
              </div>

              <div className="min-w-0">
                <div className="relative">
                  <input
                    type="text"
                    value={title}
                    title={title}
                    onChange={(e) => onChange(key, { sourceName: e.target.value })}
                    disabled={!include}
                    maxLength={MAX_COLUMN_TITLE_LENGTH}
                    style={{ paddingRight: 48 }}
                    aria-invalid={titleError ? true : undefined}
                    className={`w-full text-sm text-primary h-10 rounded-xl bg-card border pl-3 outline-none disabled:opacity-60 disabled:cursor-not-allowed ${titleError ? 'border-red-500 focus:border-red-500' : 'border-gray-200 focus:border-brand-600'}`}
                    placeholder="Column title"
                  />
                  {include && (
                    <span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] tabular-nums ${titleError ? 'text-red-600 font-semibold' : 'text-gray-500'}`}>
                      {title.length}/{MAX_COLUMN_TITLE_LENGTH}
                    </span>
                  )}
                </div>
                {titleError && <p className="mt-1 text-xs text-red-600" role="alert">{titleError}</p>}
              </div>

              <div className="relative">
                <AdvancedDropdown
                  options={fieldTypeOptions}
                  value={fieldType}
                  onChange={(value: string | string[]) => {
                    onChange(key, { fieldType: getSingleDropdownValue(value) });
                  }}
                  disabled={!include}
                  placeholder="Select field type"
                  className="text-xs [&>button]:h-10 [&>button]:py-0"
                  searchable={true}
                  maxHeight={120}
                  portal={true}
                  isImport={true}
                />
              </div>

              <div className="relative">
                {fieldType === 'attachment' ? (
                  <div className="h-10 flex items-center px-3 text-xs text-gray-400" title="An attachment column has no default value">—</div>
                ) : (
                  <DefaultValueEditor
                    fieldType={fieldType}
                    value={defaultValue}
                    disabled={!include}
                    onChange={(v) => onChange(key, { defaultValue: v })}
                  />
                )}
              </div>
            </div>
          );
        })}
        {columns.length === 0 && <div className="px-4 py-6 text-sm text-secondary">No columns detected.</div>}
      </div>
    </div>
  );
};
