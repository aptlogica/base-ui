// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { FIELD_TYPE_OPERATORS, getDefaultOperator, normalizeDateRangeValue, operatorRequiresValue, parseDateRangeValue, parseMultiSelectValue } from '../../utils/filterUtils';
import { FieldSelectDropdown } from '../shared/table/FieldSelectDropdown';
import { DateRangePicker } from '../common/Fields/DateRangePicker';
import { MultiSelect, SingleSelect, Time, User } from '../common/Fields';
import { LinkFilterValue } from '../shared/table/LinkFilterValue';
import type { ExportFieldInfo, ExportFilterCondition } from '../../service/baseExportService';

interface ExportTableFilterEditorProps {
  fields: ExportFieldInfo[];
  conditions: ExportFilterCondition[];
  onChange: (conditions: ExportFilterCondition[]) => void;
  /** With no condition, show the empty row of a table view's filter (Where, Select field, is equal, Enter a value) */
  blankRow?: boolean;
}

type OpenMenu = { row: number; kind: 'logic' | 'field' | 'operator' } | null;

// The look of the filter of a table view (FilterPopover): the same rows, buttons, menus and inputs
const BUTTON = 'px-3 py-1.5 text-sm text-primary bg-background border rounded-xl hover:bg-gray-50 flex items-center gap-1 whitespace-nowrap shrink-0';
const FIELD_BUTTON = 'w-full px-3 py-1.5 text-sm text-left text-primary bg-background border border-gray-200 rounded-xl hover:bg-gray-50 flex items-center justify-between whitespace-nowrap overflow-hidden';
const FIELD_MENU = 'flex flex-col absolute z-50 mt-1 p-2 gap-y-1 left-0 w-full min-w-[180px] bg-background border border-gray-200 rounded-xl shadow-lg max-h-64 overflow-y-auto';
const OPERATOR_MENU = 'flex flex-col absolute z-50 mt-1 p-2 gap-y-1 left-0 w-max bg-background border border-gray-200 rounded-xl shadow-lg max-h-72 overflow-y-auto';
const LOGIC_MENU = 'flex flex-col absolute z-50 gap-y-1 mt-1 p-1 left-0 w-20 bg-background border rounded-xl shadow-lg';
const INPUT = 'w-full min-w-0 px-3 py-1.5 text-sm border rounded-xl bg-background text-primary placeholder-gray-400 focus:outline-none focus:border-brand-600';
const OPTION = 'rounded-xl hover:bg-(--color-bg-brand-primary) hover:text-black transition-colors';

const NUMBER_TYPES = new Set(['number', 'decimal', 'currency', 'percent', 'year', 'rating', 'duration']);

// The split and merge dialogs sit at 10040: the menus and pickers of a value must open above them
const VALUE_MENU_Z_INDEX = 10100;

const noop = () => undefined;

// the name of a field in the picker: a link names its table, a lookup what it shows
const exportFieldTitle = (f: { title: string; linked_table?: string; lookup_of?: string }) => {
  if (f.linked_table) return `${f.title} (link to ${f.linked_table})`;
  if (f.lookup_of) return `${f.title} (lookup of ${f.lookup_of})`;
  return f.title;
};

const operatorsOf = (uidt: string) => FIELD_TYPE_OPERATORS[uidt] || FIELD_TYPE_OPERATORS.default;

/**
 * The filter builder of one table in the export dialog. It looks and works like the filter of a table view:
 * `Where <field> <operator> <value>`, then `AND` / `OR` rows, `Add filter` at the bottom. The conditions are the ones
 * a table view's filter makes, so the same operators are offered for the same field types.
 */
export const ExportTableFilterEditor: React.FC<ExportTableFilterEditorProps> = ({ fields: rawFields, conditions, onChange, blankRow = false }) => {
  // like the filter of a table view: a lookup is filtered with the control and operators of the field it shows, and an
  // attachment (or a lookup of one) cannot be filtered
  const fields = useMemo(
    () =>
      rawFields
        .map(f => (f.lookup_type ? { ...f, uidt: f.lookup_type } : f))
        .filter(f => f.uidt !== 'attachment'),
    [rawFields]
  );
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // one id for each row, kept in step with the list, so a row keeps its own state when another row is removed
  const rowIds = useRef<string[]>([]);
  const lastRowId = useRef(0);
  while (rowIds.current.length < conditions.length) {
    lastRowId.current += 1;
    rowIds.current.push(`condition-${lastRowId.current}`);
  }
  rowIds.current.length = conditions.length;
  const rows = conditions.map((cond, position) => ({ cond, id: rowIds.current[position] }));

  // a menu closes when the user clicks anywhere else
  useEffect(() => {
    if (!openMenu) return;
    const close = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [openMenu]);

  // The dialog scrolls, and a menu opens downwards: scroll so that the whole menu can be seen
  useEffect(() => {
    if (!openMenu) return;
    const frame = requestAnimationFrame(() => {
      const menu = rootRef.current?.querySelector('[data-export-filter-menu], [data-testid^="export-filter-field-options"]');
      if (menu && 'scrollIntoView' in menu) (menu as HTMLElement).scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [openMenu]);

  const update = (index: number, patch: Partial<ExportFilterCondition>) =>
    onChange(conditions.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  const remove = (index: number) => {
    setOpenMenu(null);
    rowIds.current.splice(index, 1);
    onChange(conditions.filter((_, i) => i !== index));
  };

  const add = () => {
    const first = fields[0];
    if (!first) return;
    onChange([
      ...conditions,
      { column: first.id, operator: getDefaultOperator(first.uidt), value: '', ...(conditions.length > 0 ? { logic: 'AND' as const } : {}) },
    ]);
  };

  const toggle = (row: number, kind: 'logic' | 'field' | 'operator') =>
    setOpenMenu(openMenu?.row === row && openMenu.kind === kind ? null : { row, kind });

  const renderValue = (index: number, cond: ExportFilterCondition, field: ExportFieldInfo) => {
    if (!operatorRequiresValue(cond.operator) || field.uidt === 'boolean') return null;
    const options = field.options || [];
    const stop = (e: React.SyntheticEvent) => e.stopPropagation();

    const multi = field.uidt === 'multiSelect' || (field.uidt === 'select' && cond.operator.includes('any of'));
    if (multi && options.length > 0) {
      return (
        <div className="flex-1 min-w-0 w-full" role="none" onClick={stop} onKeyDown={stop}>
          <MultiSelect
            value={parseMultiSelectValue(cond.value)}
            onChange={(val: string[]) => update(index, { value: val.length > 0 ? JSON.stringify(val) : '' })}
            options={options}
            allowEdit={true}
            isBorder={true}
            commitOnSelect={true}
            menuZIndex={VALUE_MENU_Z_INDEX}
          />
        </div>
      );
    }
    if (field.uidt === 'select' && options.length > 0) {
      return (
        <div className="flex-1 min-w-0 w-full" role="none" onClick={stop} onKeyDown={stop}>
          <SingleSelect value={cond.value} onChange={(val: string) => update(index, { value: val })} options={options} allowEdit={true} isBorder={true} menuZIndex={VALUE_MENU_Z_INDEX} />
        </div>
      );
    }
    if (field.uidt === 'date') {
      // like the filter of a table view: a range of days, inclusive, one day when the end is left blank
      return (
        <div className="flex-1 min-w-0 w-full" role="none" onClick={stop} onKeyDown={noop}>
          <DateRangePicker
            value={parseDateRangeValue(cond.value)}
            onChange={(next) => update(index, { value: normalizeDateRangeValue(next) })}
            isBorder={true}
            menuZIndex={VALUE_MENU_Z_INDEX}
          />
        </div>
      );
    }
    if (field.uidt === 'time') {
      return (
        <div className="flex-1 min-w-0 w-full" role="none" onClick={stop} onKeyDown={noop}>
          <Time
            value={cond.value}
            onChange={(v: unknown) => update(index, { value: String(v) })}
            config={{ timeFormat: 'HH:mm', hourFormat: '24' }}
            allowEdit={true}
            isBorder={true}
            menuZIndex={VALUE_MENU_Z_INDEX}
          />
        </div>
      );
    }
    if (field.uidt === 'user') {
      // like the filter of a table view: the chosen users, stored as their ids separated by commas
      return (
        <div className="flex-1 min-w-[260px] w-full" role="none" onClick={stop} onKeyDown={noop}>
          <User
            value={cond.value}
            onChange={(val) => update(index, { value: Array.isArray(val) ? val.join(',') : (val || '') })}
            isBorder={true}
            menuZIndex={VALUE_MENU_Z_INDEX}
          />
        </div>
      );
    }
    if (field.uidt === 'links') {
      return (
        <LinkFilterValue
          value={cond.value}
          onChange={(v) => update(index, { value: v })}
          linkedTableId={field.linked_table_id}
          displayColumnId={field.display_column_id}
          inputClassName={INPUT}
        />
      );
    }
    return (
      <input
        type={NUMBER_TYPES.has(field.uidt) ? 'number' : 'text'}
        className={INPUT}
        placeholder="Enter a value"
        value={cond.value}
        aria-label="Value"
        onChange={(e) => update(index, { value: e.target.value })}
        onClick={stop}
        onMouseDown={stop}
      />
    );
  };

  const blankMenuOpen = openMenu?.row === -1 && openMenu.kind === 'field';
  const pickFirst = (key: string) => {
    const picked = fields.find((f) => f.id === key);
    if (picked) onChange([{ column: picked.id, operator: getDefaultOperator(picked.uidt), value: '' }]);
    setOpenMenu(null);
  };

  return (
    <div ref={rootRef} className="min-w-0 bg-background border border-gray-200 rounded-xl p-4">
      {blankRow && conditions.length === 0 && fields.length > 0 && (
        <div className="flex items-center gap-2 mb-3" data-testid="export-filter-blank-row">
          <button type="button" className="px-3 py-1.5 text-sm text-gray-600 bg-gray-100 border rounded-xl shrink-0">Where</button>
          <div className="relative flex-1 min-w-0">
            <FieldSelectDropdown
              options={fields.map((f) => ({ key: f.id, title: exportFieldTitle(f), uidt: f.uidt }))}
              isOpen={blankMenuOpen}
              onToggle={() => setOpenMenu(blankMenuOpen ? null : { row: -1, kind: 'field' })}
              onSelect={pickFirst}
              placeholder="Select field"
              menuTestId="export-filter-field-options-blank"
              buttonClassName={FIELD_BUTTON}
              menuClassName={FIELD_MENU}
              optionClassName={(_, isSelected) =>
                `w-full flex items-center gap-2 px-3 py-2 text-sm ${OPTION} whitespace-nowrap ${isSelected ? 'bg-(--color-bg-brand-primary) text-black' : 'text-primary'}`
              }
            />
          </div>
          <button type="button" disabled className={`${BUTTON} opacity-70`}>
            is equal
            <ChevronDown className="h-3 w-3" />
          </button>
          <div className="flex-1 min-w-0">
            <input type="text" disabled className={INPUT} placeholder="Enter a value" aria-label="Value" />
          </div>
        </div>
      )}
      {rows.map(({ cond, id }, index) => {
        const field = fields.find((f) => f.id === cond.column) || fields[0];
        if (!field) return null;
        const operators = operatorsOf(field.uidt);
        const logic = cond.logic || 'AND';
        return (
          <div key={id} className="flex items-center gap-2 mb-3">
            {/* Where / AND / OR */}
            <div className="relative shrink-0">
              {index === 0 ? (
                <button type="button" className="px-3 py-1.5 text-sm text-gray-600 bg-gray-100 border rounded-xl hover:bg-gray-200">
                  Where
                </button>
              ) : (
                <>
                  <button type="button" className={BUTTON} onClick={() => toggle(index, 'logic')} aria-label="Join with the previous condition">
                    {logic}
                    <ChevronDown className={`h-3 w-3 transition-transform ${openMenu?.row === index && openMenu.kind === 'logic' ? 'rotate-180' : ''}`} />
                  </button>
                  {openMenu?.row === index && openMenu.kind === 'logic' && (
                    <div className={LOGIC_MENU} data-export-filter-menu>
                      {(['AND', 'OR'] as const).map((value) => (
                        <button
                          key={value}
                          type="button"
                          className={`w-full text-left px-3 py-1.5 text-sm ${OPTION} ${logic === value ? 'bg-(--color-bg-brand-primary) text-black' : 'text-primary'}`}
                          onClick={() => {
                            update(index, { logic: value });
                            setOpenMenu(null);
                          }}
                        >
                          {value}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Field */}
            <div className="relative flex-1 min-w-0">
              <FieldSelectDropdown
                options={fields.map((f) => ({ key: f.id, title: exportFieldTitle(f), uidt: f.uidt }))}
                selectedKey={field.id}
                isOpen={openMenu?.row === index && openMenu.kind === 'field'}
                onToggle={() => toggle(index, 'field')}
                onSelect={(key) => {
                  const picked = fields.find((f) => f.id === key);
                  if (picked) update(index, { column: picked.id, operator: getDefaultOperator(picked.uidt), value: '' });
                  setOpenMenu(null);
                }}
                placeholder="Select field"
                menuTestId={`export-filter-field-options-${index}`}
                buttonClassName={FIELD_BUTTON}
                menuClassName={FIELD_MENU}
                optionClassName={(_, isSelected) =>
                  `w-full flex items-center gap-2 px-3 py-2 text-sm ${OPTION} whitespace-nowrap ${isSelected ? 'bg-(--color-bg-brand-primary) text-black' : 'text-primary'}`
                }
              />
            </div>

            {/* Operator (a date is always "is within" a range, so like in a table view there is nothing to choose) */}
            {field.uidt !== 'date' && (
            <div className="relative shrink-0">
              <button type="button" className={BUTTON} onClick={() => toggle(index, 'operator')} aria-label="Operator">
                {operators.find((op) => op.value === cond.operator)?.label || 'is'}
                <ChevronDown className={`h-3 w-3 transition-transform ${openMenu?.row === index && openMenu.kind === 'operator' ? 'rotate-180' : ''}`} />
              </button>
              {openMenu?.row === index && openMenu.kind === 'operator' && (
                <div className={OPERATOR_MENU} data-export-filter-menu>
                  {operators.map((op) => (
                    <button
                      key={op.value}
                      type="button"
                      className={`w-full flex items-center gap-2 px-3 py-2 text-sm ${OPTION} ${cond.operator === op.value ? 'bg-(--color-bg-brand-primary) text-black' : 'text-primary'}`}
                      onClick={() => {
                        update(index, { operator: op.value, value: operatorRequiresValue(op.value) ? cond.value : '' });
                        setOpenMenu(null);
                      }}
                    >
                      <span>{op.label}</span>
                      {cond.operator === op.value && <Check className="w-4 h-4 ml-auto text-black" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            )}

            {/* Value */}
            <div className="flex-1 min-w-0">{renderValue(index, cond, field)}</div>

            {/* Actions */}
            <div className="flex items-center gap-1 shrink-0">
              <button type="button" className="p-1 text-gray-400 hover:text-red-600" onClick={() => remove(index)} aria-label="Remove filter">
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          </div>
        );
      })}

      <div className="flex items-center gap-2 pt-3 border-t">
        <button
          type="button"
          className={`flex items-center gap-1 px-3 py-1.5 text-sm rounded-xl ${fields.length > 0 ? 'text-primary hover:bg-(--color-bg-brand-primary) hover:text-black' : 'text-gray-400 cursor-not-allowed opacity-60'}`}
          disabled={fields.length === 0}
          onClick={add}
        >
          <Plus className="w-5 h-5" />
          Add filter
        </button>
      </div>
    </div>
  );
};
