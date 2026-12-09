// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo } from 'react';
import { LinksField } from '../../common/Fields/LinksField';
import { useTable } from '../../../hooks/useApi';
import { parseMultiSelectValue } from '../../../utils/filterUtils';
import { getLinkDisplayColumn, getRecordLabel } from '../../../utils/recordLabel';

interface LinkFilterValueProps {
  /** the names of the condition, as a JSON list (the same value a multi-select field's filter keeps) */
  value: string;
  onChange: (value: string) => void;
  /** the id of the table the link points at, and the column of it that the link shows */
  linkedTableId?: string;
  displayColumnId?: string;
  /** Offer the records only when the link has a display column. The export needs that, because the server compares the
   * text of that column; a view compares what its own cells show, so it does not. */
  requireDisplayColumn?: boolean;
  inputClassName: string;
}

/**
 * The value of a condition on a link field. It is the picker of the link field itself (search the records of the linked
 * table, add and remove them, loaded 30 at a time), used without saving anything: choosing records only changes the
 * condition. The condition keeps the names the chosen records show, as a JSON list, so "contains any of" and the other
 * operators compare names.
 *
 * A link that cannot be listed (no linked table, or no display column when one is required) is typed instead: the names
 * separated by commas.
 */
export const LinkFilterValue: React.FC<LinkFilterValueProps> = ({ value, onChange, linkedTableId, displayColumnId, requireDisplayColumn = true, inputClassName }) => {
  const canPick = !!linkedTableId && (!requireDisplayColumn || !!displayColumnId);
  // the same query the picker uses, so the records are read once
  const { data } = useTable(canPick ? linkedTableId : '');

  const { records, display } = useMemo(() => {
    const payload = data as { data?: { records?: any[]; columns?: any[] } } | undefined;
    return {
      records: payload?.data?.records ?? [],
      display: getLinkDisplayColumn({ display_column_id: displayColumnId }, payload?.data?.columns),
    };
  }, [data, displayColumnId]);

  // the records the chosen names stand for (the first record of each name)
  const selected = useMemo(() => {
    const byName = new Map<string, any>();
    for (const record of records) {
      const name = getRecordLabel(record, display).trim();
      if (name && !byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), record);
    }
    return parseMultiSelectValue(value)
      .map((name) => byName.get(String(name).trim().toLowerCase()))
      .filter(Boolean)
      .map((record) => ({ id: record.id }));
  }, [value, records, display]);

  if (!canPick) {
    return (
      <input
        type="text"
        className={inputClassName}
        placeholder="Enter names, separated by commas"
        value={value}
        aria-label="Value"
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      />
    );
  }

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div className="flex-1 min-w-0 w-full" role="none" onClick={stop} onKeyDown={stop}>
      <LinksField
        field={{
          id: 'link-filter-value',
          title: 'Value',
          meta: { relation: { with: String(linkedTableId), type: 'has-many' }, entity_role: 'source', display_column_id: displayColumnId },
        }}
        value={selected}
        onChange={(chosen: Array<Record<string, unknown>>) => {
          const names: string[] = [];
          for (const record of chosen ?? []) {
            const name = getRecordLabel(record, display).trim();
            if (name && !names.includes(name)) names.push(name);
          }
          onChange(names.length > 0 ? JSON.stringify(names) : '');
        }}
        persistImmediately={false}
        // several records can be chosen, whatever the relation of the link is; the header does not name a relation
        allowMultiple
        headerTitle="Select records"
        isBorder={true}
        placeholder="Select records..."
      />
    </div>
  );
};
