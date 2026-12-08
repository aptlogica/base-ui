// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo } from 'react';
import { KeyRound } from 'lucide-react';
import type { SbaseTable } from './sbaseFile';
import type { ResolvedSelection, SbaseSelection } from './sbaseSelection';
import { MAX_COLUMN_TITLE_LENGTH, validateColumnTitle } from './importColumnTitle';
import { getFieldTypeIconComponent } from '../../../types/fieldTypes';
import AdvancedDropdown from '../../common/dropdown/AdvancedDropdown';
import { DefaultValueEditor } from './DefaultValueEditor';
import { getSingleDropdownValue } from './importDropdownValue';
import { fieldTypeChoices, hasNoDefault, typeLabel as labelOf, type TypeChanges } from './sbaseFieldType';

type Props = {
  table: SbaseTable;
  selection: SbaseSelection;
  resolved: ResolvedSelection;
  onToggle: (fieldKey: string) => void;
  onTitle: (fieldKey: string, title: string) => void;
  /** The type a field is created with: the choice of the review, and the fields that follow a link that changed */
  typeChanges: TypeChanges;
  onType: (fieldKey: string, uidt: string) => void;
  onDefault: (fieldKey: string, value: string) => void;
};


/**
 * The fields of the selected table, laid out as the Configure Columns of the other reviews: include checkbox, the name in the
 * file, the title (editable), the type (a dropdown: the type of the file first, then the types of the other reviews) and the
 * default value (the same editor as the other reviews). Badges say what a field is (primary key, link to a table, lookup,
 * formula). A field that goes because of another one is greyed with the reason; a field that follows a link that changed type
 * says so (what does not fit a new type is told under the review).
 */
export const SbaseFieldList: React.FC<Props> = ({ table, selection, resolved, onToggle, onTitle, typeChanges, onType, onDefault }) => {
  const optionsFor = useMemo(() => {
    const cache = new Map<string, Array<{ label: string; value: string; icon: React.ReactNode }>>();
    return (fileType: string) => {
      let options = cache.get(fileType);
      if (!options) {
        // the type of the file first (named plainly, like the others), then the types the other reviews offer
        options = fieldTypeChoices(fileType).map((type) => ({
          label: labelOf(type),
          value: type,
          icon: getFieldTypeIconComponent(type, 'w-4 h-4 text-gray-400'),
        }));
        cache.set(fileType, options);
      }
      return options;
    };
  }, []);
  const fields = table.fields.filter((f) => !f.system);
  const choice = selection.tables[table.key];
  const includedCount = fields.filter((f) => resolved.fieldShown[f.key]).length;
  const rowTemplate = 'grid-cols-[20px_minmax(0,0.85fr)_minmax(0,1.6fr)_minmax(0,0.85fr)_minmax(0,0.85fr)] items-center';
  return (
    <div className="overflow-hidden flex flex-col lg:flex-1 lg:min-h-0">
      <div className="flex items-center justify-start flex-wrap gap-4 py-4 shrink-0">
        <div className="text-sm font-semibold text-primary">Configure Columns</div>
        <div className="inline-flex items-center rounded-full bg-gray-100 px-3 py-1 text-xs text-secondary">
          {fields.length} columns detected &bull; {includedCount} columns selected for import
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
        {fields.map((f) => {
          const state = choice?.fields[f.key];
          const included = resolved.fieldShown[f.key];
          const reason = resolved.reasons[f.key];
          const isPrimary = (table.primary_key ?? []).includes(f.key);
          const title = state?.title ?? f.title;
          const problem = included ? validateColumnTitle(title) : '';
          const forced = typeChanges.newType[f.key] !== undefined && typeChanges.newType[f.key] !== (state?.uidt ?? f.uidt);
          const uidt = typeChanges.newType[f.key] ?? state?.uidt ?? f.uidt;
          let checkboxTitle: string | undefined;
          if (reason) checkboxTitle = `Not imported: ${reason}. Tick it to import it with what it needs.`;
          else if (isPrimary) checkboxTitle = 'Unticking a primary key column leaves out the whole key; the table keeps its default key';
          return (
            <div key={f.key} className={`grid ${rowTemplate} gap-3 items-start p-3 border-b last:border-b-0 ${included ? '' : 'bg-gray-50'}`}>
              <div className="h-6 w-6 inline-flex items-center justify-center">
                <input
                  type="checkbox"
                  className="checkbox-primary-brand"
                  checked={included}
                  onChange={() => onToggle(f.key)}
                  aria-label={`Include ${f.title}`}
                  title={checkboxTitle}
                />
              </div>

              <div className="min-w-0 flex items-center gap-1.5">
                <div className="text-sm text-primary truncate font-medium" title={f.title}>{f.title}</div>
                {isPrimary && (() => {
                  // the same key icon the grid puts on a key field; a composite key says which part this field is
                  const keyFields = table.primary_key ?? [];
                  const label = keyFields.length > 1 ? `Primary key field ${keyFields.indexOf(f.key) + 1} of ${keyFields.length}` : 'Primary key';
                  return (
                    <span title={label} aria-label={label} role="img" className="shrink-0 inline-flex">
                      <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                    </span>
                  );
                })()}
              </div>

              <div className="min-w-0">
                <div className="relative">
                  <input
                    type="text"
                    value={title}
                    title={title}
                    onChange={(e) => onTitle(f.key, e.target.value)}
                    disabled={!included}
                    maxLength={MAX_COLUMN_TITLE_LENGTH}
                    style={{ paddingRight: 48 }}
                    aria-label={`Title of ${f.title}`}
                    aria-invalid={problem ? true : undefined}
                    className={`w-full text-sm text-primary h-10 rounded-xl bg-card border pl-3 outline-none disabled:opacity-60 disabled:cursor-not-allowed ${problem ? 'border-red-500 focus:border-red-500' : 'border-gray-200 focus:border-brand-600'}`}
                    placeholder="Column title"
                  />
                  {included && (
                    <span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] tabular-nums ${problem ? 'text-red-600 font-semibold' : 'text-gray-500'}`}>
                      {title.length}/{MAX_COLUMN_TITLE_LENGTH}
                    </span>
                  )}
                </div>
                {problem && <p className="mt-1 text-xs text-red-600" role="alert">{problem}</p>}
              </div>

              <div className="min-w-0">
                <div className="relative" title={forced ? 'This field becomes text because a link or field it depends on changed type' : undefined}>
                  <AdvancedDropdown
                    options={optionsFor(f.uidt)}
                    value={uidt}
                    onChange={(value: string | string[]) => onType(f.key, getSingleDropdownValue(value))}
                    disabled={!included || forced}
                    placeholder="Select field type"
                    className="text-xs [&>button]:h-10 [&>button]:py-0"
                    searchable={true}
                    maxHeight={120}
                    portal={true}
                    isImport={true}
                  />
                </div>
              </div>

              <div className="relative">
                {hasNoDefault(uidt) ? (
                  // the same box as the other columns, but it takes no value: this type has no default
                  <input type="text" disabled placeholder="default value" title="This type has no default value" className="field-component field-component-border h-10! w-full! rounded-xl! disabled:opacity-60 disabled:cursor-not-allowed" />
                ) : (
                  <DefaultValueEditor fieldType={uidt} value={state?.defaultValue ?? ''} disabled={!included} onChange={(v) => onDefault(f.key, v)} />
                )}
              </div>

            </div>
          );
        })}
        {fields.length === 0 && <div className="px-4 py-6 text-sm text-secondary">No columns detected.</div>}
      </div>
    </div>
  );
};
