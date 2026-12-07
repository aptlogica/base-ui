// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import type { OpenedSbase } from "./sbaseFile";
import type { ResolvedSelection, SbaseSelection } from "./sbaseSelection";
import {
  resolveMisfits,
  resolveTypeChanges,
  typeLabel,
} from "./sbaseFieldType";

type Props = {
  opened: OpenedSbase;
  selection: SbaseSelection;
  resolved: ResolvedSelection;
  includeData: boolean;
  /** What the browser found that the server would refuse: Import Base is blocked while there is one */
  problems: string[];
  /** What will not be imported and why (it does not block) */
  warnings: string[];
  importDisabled: boolean;
  onCancel: () => void;
  onBack: () => void;
  onImport: () => void;
};

/** The kind a warning is about, for the counts in the header of the box */
const warningKind = (w: string): string => {
  const m =
    /^The (?:(?:link|lookup|rollup|formula|attachment) )?(column|function|trigger|constraint|view|table)\b/i.exec(
      w,
    ) ?? /^(Table)\b/.exec(w);
  if (!m) return "other";
  return m[1].toLowerCase();
};
const KIND_LABEL: Record<string, [string, string]> = {
  column: ["column", "columns"],
  function: ["function", "functions"],
  trigger: ["trigger", "triggers"],
  constraint: ["constraint", "constraints"],
  view: ["view", "views"],
  table: ["table", "tables"],
  other: ["other", "other"],
};

/**
 * The bottom bar of the Sereni Base review: the buttons, and at the left what to know before importing. A problem (red) blocks
 * the import. Warnings (amber) do not: what will not be imported, what a changed type touches, and the values that do not fit a
 * new type, which are skipped and logged. With nothing to say it tells that the import runs in the background.
 */
const misfitWarning = (
  m: { count: number; examples: string[] },
  fieldTitle: string,
  tableTitle: string,
  type: string,
): string =>
  `${m.count.toLocaleString()} value${m.count === 1 ? "" : "s"} in the column "${fieldTitle}" of table "${tableTitle}" cannot be converted to ${type} (for example ${m.examples.join("; ")}).`;

export const SbaseReviewFooter: React.FC<Props> = ({
  opened,
  selection,
  resolved,
  includeData,
  problems,
  warnings,
  importDisabled,
  onCancel,
  onBack,
  onImport,
}) => {
  const [open, setOpen] = useState(false);
  const typeChanges = useMemo(
    () => resolveTypeChanges(opened.doc, selection, resolved),
    [opened, selection, resolved],
  );
  // the values that do not fit are counted over all the rows: only when a type or a choice of fields changes, not on each key typed in a title
  const typeKey = JSON.stringify([
    typeChanges.newType,
    resolved.fieldIncluded,
    resolved.tableIncluded,
  ]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const misfits = useMemo(
    () =>
      includeData
        ? resolveMisfits(opened.doc, resolved, typeChanges.newType)
        : { byField: {}, rows: 0 },
    [opened, typeKey, includeData],
  );

  const all = useMemo(() => {
    const list = [...warnings, ...typeChanges.notes];
    for (const t of opened.doc.schema.tables) {
      for (const f of t.fields) {
        const m = misfits.byField[f.key];
        if (m) list.push(misfitWarning(m, f.title, t.title, typeLabel(typeChanges.newType[f.key])));
      }
    }
    return [...new Set(list)];
  }, [warnings, typeChanges, misfits, opened]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const w of all) {
      const k = warningKind(w);
      c[k] = (c[k] ?? 0) + 1;
    }
    return Object.entries(c);
  }, [all]);

  const misfitRowsLabel = misfits.rows === 1 ? "" : "s";
  const misfitSummary =
    misfits.rows > 0
      ? ` · ${misfits.rows.toLocaleString()} row${misfitRowsLabel} with a value that cannot be converted`
      : "";

  return (
    <div className="shrink-0">
      {(problems.length > 0 || all.length > 0 || misfits.rows > 0) && (
        <div className="px-4 pb-3 text-xs">
          {problems.length > 0 ? (
            <p className="text-red-600 truncate" role="alert">
              {problems[0]}
              {problems.length > 1 ? ` (and ${problems.length - 1} more)` : ""}
            </p>
          ) : null}
          {problems.length === 0 && (all.length > 0 || misfits.rows > 0) && (
            <div
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800"
              role="status"
              aria-label="Warnings"
            >
              <div className="flex items-center gap-2 flex-wrap">
                <AlertTriangle
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-semibold">
                  {all.length} {all.length === 1 ? "item" : "items"} will not be
                  imported or will change
                  {misfitSummary}
                </span>
                {counts.map(([k, n]) => (
                  <span
                    key={k}
                    className="rounded-full bg-amber-100 px-2 text-[11px]"
                  >
                    {n} {KIND_LABEL[k][n === 1 ? 0 : 1]}
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => setOpen((v) => !v)}
                  aria-expanded={open}
                  className="ml-auto inline-flex items-center gap-1 font-semibold underline"
                >
                  View details
                  {open ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
              {open && (
                <ul className="mt-1 list-disc pl-5 max-h-24 overflow-y-auto">
                  {all.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
              {misfits.rows > 0 && (
                <p className="mt-1">
                  Those rows are skipped and listed in the error log; the rest
                  is imported.
                </p>
              )}
            </div>
          )}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 p-4 border-t">
        <p className="min-w-0 flex-1 text-xs text-secondary truncate">
          Import runs as a background job. You can minimize this dialog and follow it in Jobs.
        </p>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="px-8 py-2 rounded-xl border bg-card hover:bg-gray-50 text-gray-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-8 py-2 rounded-xl border bg-card hover:bg-gray-50 text-gray-700"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onImport}
            disabled={importDisabled}
            className="px-8 py-2 rounded-xl btn-primary font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Import Base
          </button>
        </div>
      </div>
    </div>
  );
};
