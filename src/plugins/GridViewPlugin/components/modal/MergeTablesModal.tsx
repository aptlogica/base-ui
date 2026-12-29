// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { MergeMatch } from 'serenibase-sdk';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Table2, X } from 'lucide-react';
import { useToast } from '../../../../components/common/Toast';
import { queryKeys } from '../../../../hooks/useApi';
import {
  getColumnsByTableIdService,
  getTablesByBaseIdService,
  mergeTablesService,
  previewMergeTablesService,
} from '../../../../service/clientService';
import {
  AfterMergeSection,
  ColumnMappingSection,
  MatchSection,
  MergeDoneScreen,
  MergeIntoSection,
  MergeKindPicker,
  MergeNotes,
  MergePreviewPane,
  TablesToMerge,
  UnmatchedSection,
} from './MergeTablesSections';
import {
  baseColumnsOf,
  baseIdOf,
  buildMergeParams,
  choiceOf,
  collectMergeErrors,
  columnsOfResponse,
  completeConditions,
  includedColumns,
  INTO_NEW,
  otherTablesOf,
  outcomeOf,
  problemsOf,
  resolveMap,
  toMergeColumns,
  type MergeInput,
  type MergeKind,
  type MergeOutcome,
  type MergePreview,
  type MergeTableInfo,
  type TableChoice,
} from './mergeTablesHelpers';
import { isNameProblem, useNewTableName, type NameAnswer } from './newTableName';

// Merge Tables dialog (docs/MERGE_TABLES_PLAN.md, docs/MERGE_TABLES_FLOW.md): this table and others are combined into a
// new table or into one of them. The preview comes from the server; nothing is written until "Merge Tables".

interface MergeTablesModalProps {
  isOpen: boolean;
  onClose: () => void;
  tableData?: { model: any; columns: any[]; records: any[] };
  /** Called after a merge, so the grid reloads this table */
  onMerge?: () => void;
  /** Called with the id of the table the user chooses to open from the result screen */
  onOpenTable?: (tableId: string) => void;
}

const fetchPreview = async (tableId: string, params: ReturnType<typeof buildMergeParams>): Promise<{ preview: MergePreview | null; failed: string[] }> => {
  try {
    const res: any = await previewMergeTablesService(tableId, params);
    return { preview: (res?.data ?? res) as MergePreview, failed: [] };
  } catch (err) {
    return { preview: null, failed: problemsOf(err) };
  }
};

// The name of the new table: suggested by the server, or checked by it when one is given. No rows are read.
const askMergeName = async (tableId: string, title?: string): Promise<NameAnswer> => {
  const res: any = await previewMergeTablesService(tableId, {
    kind: 'rows', tables: [{ table_id: tableId }], name_only: true, ...(title ? { new_table_title: title } : {}),
  });
  const result = (res?.data ?? res) as MergePreview;
  return { title: result.result.title, errors: result.errors ?? [] };
};

// The preview: asked again, after a short pause, whenever the choices change
const useMergePreview = (enabled: boolean, tableId: string, params: ReturnType<typeof buildMergeParams>) => {
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [previewFailed, setPreviewFailed] = useState<string[]>([]);
  const requestId = useRef(0);
  const key = JSON.stringify(params);
  useEffect(() => {
    if (!enabled) {
      setPreview(null);
      setPreviewFailed([]);
      return;
    }
    const id = ++requestId.current;
    const timer = window.setTimeout(async () => {
      const result = await fetchPreview(tableId, JSON.parse(key));
      if (id !== requestId.current) return;
      setPreview(result.preview);
      setPreviewFailed(result.failed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [enabled, tableId, key]);
  return { preview, setPreview, previewFailed, setPreviewFailed };
};

// The other tables of the base, and the fields of the ones chosen
const useMergeTables = (isOpen: boolean, baseId: string, tableId: string, withIds: string[]) => {
  const tablesQuery = useQuery({
    queryKey: queryKeys.tables(baseId),
    queryFn: () => getTablesByBaseIdService(baseId),
    enabled: isOpen && Boolean(baseId),
  });
  const others = useMemo(() => otherTablesOf(tablesQuery.data, tableId), [tablesQuery.data, tableId]);
  const chosen = withIds.filter(Boolean);
  const columnQueries = useQueries({
    queries: chosen.map((id) => ({
      queryKey: ['merge-columns', id],
      queryFn: () => getColumnsByTableIdService(id),
      enabled: isOpen,
    })),
  });
  const loading = columnQueries.some((q) => q.isLoading);
  const infos = useMemo(() => {
    const out: Record<string, MergeTableInfo> = {};
    chosen.forEach((id, i) => {
      out[id] = { id, title: others.find((o) => o.id === id)?.title ?? '', columns: toMergeColumns(columnsOfResponse(columnQueries[i]?.data)) };
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen.join('|'), others, columnQueries.map((q) => q.dataUpdatedAt).join('|')]);
  return { others, infos, loading };
};

export const MergeTablesModal: React.FC<Readonly<MergeTablesModalProps>> = ({ isOpen, onClose, tableData, onMerge, onOpenTable }) => {
  const toast = useToast();
  const queryClient = useQueryClient();

  const model = tableData?.model;
  const tableId = String(model?.id ?? '');
  const baseId = String(model?.base_id ?? '');
  const tableTitle = String(model?.title ?? 'table');

  const [kind, setKind] = useState<MergeKind>('rows');
  const [withIds, setWithIds] = useState<string[]>(['']);
  const [choices, setChoices] = useState<Record<string, TableChoice>>({});
  const [target, setTarget] = useState<string>(INTO_NEW);
  const [mapOverrides, setMapOverrides] = useState<Record<string, Record<string, string>>>({});
  const [unmatched, setUnmatched] = useState<'keep' | 'drop' | 'all'>('keep');
  const [match, setMatch] = useState<MergeMatch>({ mode: 'position' });
  const [deleteData, setDeleteData] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const [showDetails, setShowDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<MergeOutcome | null>(null);

  const newName = useNewTableName({ isOpen, tableId, ask: (name) => askMergeName(tableId, name) });
  const { others, infos, loading } = useMergeTables(isOpen, baseId, tableId, withIds);

  const thisInfo = useMemo<MergeTableInfo>(
    () => ({ id: tableId, title: tableTitle, columns: toMergeColumns(tableData?.columns) }),
    [tableId, tableTitle, tableData?.columns],
  );
  const tables = useMemo(() => [thisInfo, ...withIds.filter((id) => id && infos[id]).map((id) => infos[id])], [thisInfo, withIds, infos]);

  // The target is always one of the merged tables
  const targetValid = target === INTO_NEW || tables.some((t) => t.id === target);
  const effectiveTarget = targetValid ? target : INTO_NEW;

  // What the dialog sends: the fields of each table merged in, where they go, and how rows are matched
  const resolved = useMemo<MergeInput>(() => {
    const draft: MergeInput = { kind, tables, thisId: tableId, target: effectiveTarget, choices, maps: {}, match, unmatched, deleteData };
    const base = baseColumnsOf(draft);
    const baseId_ = baseIdOf(draft);
    for (const t of tables.filter((x) => x.id !== baseId_)) {
      draft.maps[t.id] = resolveMap(includedColumns(t, choiceOf(choices, t.id)), base, mapOverrides[t.id]);
    }
    return draft;
  }, [kind, tables, tableId, effectiveTarget, choices, mapOverrides, match, unmatched, deleteData]);

  const params = useMemo(() => buildMergeParams(resolved), [resolved]);
  const filtersComplete = kind !== 'rows' || tables.every((t) => completeConditions(choiceOf(choices, t.id).conditions).length === choiceOf(choices, t.id).conditions.length);
  const canPreview = isOpen && !done && Boolean(tableId) && tables.length === 2 && !loading && filtersComplete && (match.mode !== 'column' || kind !== 'columns' || Boolean(match.base_column_id && match.column_id));

  const { preview, setPreview, previewFailed, setPreviewFailed } = useMergePreview(canPreview, tableId, params);

  // Start fresh every time the dialog opens
  useEffect(() => {
    if (!isOpen) return;
    setKind('rows');
    setWithIds(['']);
    setChoices({});
    setTarget(INTO_NEW);
    setMapOverrides({});
    setUnmatched('keep');
    setMatch({ mode: 'position' });
    setDeleteData(false);
    setEditing(null);
    setOpenIds({});
    setShowDetails(false);
    setPreview(null);
    setPreviewFailed([]);
    setDone(null);
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tableId]);

  const errors = useMemo(
    () => collectMergeErrors(resolved, loading, previewFailed, preview),
    [resolved, loading, previewFailed, preview],
  );
  const nameReady = effectiveTarget !== INTO_NEW || newName.ready;
  const warnings = preview?.warnings ?? [];
  const canMerge = !busy && nameReady && errors.length === 0 && canPreview && Boolean(preview);

  const refreshAfterMerge = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.tables(baseId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
    for (const t of tables) void queryClient.invalidateQueries({ queryKey: ['tables', t.id] });
  }, [queryClient, baseId, tables]);

  const handleMerge = async () => {
    if (!canMerge) return;
    setBusy(true);
    try {
      const res: any = await mergeTablesService(tableId, {
        ...params,
        ...(effectiveTarget === INTO_NEW && newName.titleToSend ? { new_table_title: newName.titleToSend } : {}),
      });
      const outcome = outcomeOf(res, effectiveTarget !== INTO_NEW, newName.title);
      refreshAfterMerge();
      onMerge?.();
      if (onOpenTable && outcome.id) {
        // go straight to the table the data was merged into: the new table, or the table it was merged into
        toast.success(outcome.existing ? `${outcome.addedRows} rows were added to “${outcome.title}”.` : `Merged into the new table “${outcome.title}”.`);
        onClose();
        if (outcome.id !== tableId) onOpenTable(outcome.id);
      } else {
        setDone(outcome);
      }
    } catch (err) {
      const problems = problemsOf(err);
      toast.error(problems[0], { title: 'Merge failed' });
      newName.setProblem(problems.find(isNameProblem) ?? '');
      setPreviewFailed(problems.filter((p) => !isNameProblem(p)));
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) return null;

  const incoming = tables.filter((t) => t.id !== baseIdOf(resolved));
  const baseInfo = tables.find((t) => t.id === baseIdOf(resolved)) ?? thisInfo;
  const baseColumns = baseColumnsOf(resolved);
  const setChoice = (id: string, c: TableChoice) => setChoices((prev) => ({ ...prev, [id]: c }));
  const chooseTable = (slot: number, id: string) => setWithIds((prev) => prev.map((x, i) => (i === slot ? id : x)));
  const removeSlot = (slot: number) => setWithIds((prev) => (prev.length === 1 ? [''] : prev.filter((_, i) => i !== slot)));

  return createPortal(
    <div className="fixed inset-0 z-10040 flex items-center justify-center p-4">
      <button type="button" aria-label="Close merge tables" className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} />

      <dialog
        open
        aria-label="Merge Tables"
        className="relative z-10041 m-0 flex h-[min(900px,95vh)] w-[min(1240px,96vw)] flex-col overflow-hidden rounded-2xl bg-card p-0 text-[inherit] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b px-6 py-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <Table2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">Merge Tables: {tableTitle}</h2>
              <p className="text-sm text-secondary">Combine tables into one.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-xl p-2 text-secondary transition-colors hover:bg-gray-100 hover:text-primary">
            <X className="h-5 w-5" />
          </button>
        </div>

        {done ? (
          <MergeDoneScreen done={done} onClose={onClose} onOpenTable={onOpenTable} />
        ) : (
          <>
            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[580px_1fr]">
              <div className="flex flex-col gap-y-5 overflow-y-auto border-r px-6 py-5">
                <MergeKindPicker kind={kind} onChange={setKind} />
                <TablesToMerge
                  thisInfo={thisInfo} others={others} withIds={withIds} infos={infos} choices={choices} kind={kind} target={effectiveTarget}
                  editing={editing} onEditing={setEditing} onChoose={chooseTable}
                  onRemove={removeSlot} onChoice={setChoice}
                />
                <MergeIntoSection tables={tables} target={effectiveTarget} title={newName.title} nameError={newName.error} onTarget={setTarget} onTitle={newName.setTitle} />

                {incoming.length > 0 && kind === 'rows' && (
                  <ColumnMappingSection
                    incoming={incoming} includedOf={(t) => includedColumns(t, choiceOf(choices, t.id))} base={baseColumns} maps={resolved.maps}
                    openIds={openIds} targetLabel={effectiveTarget === INTO_NEW ? 'new table' : `“${baseInfo.title}”`}
                    onToggle={(id, open) => setOpenIds((prev) => ({ ...prev, [id]: open }))}
                    onMap={(tid, cid, value) => setMapOverrides((prev) => ({ ...prev, [tid]: { ...resolved.maps[tid], ...prev[tid], [cid]: value } }))}
                  />
                )}
                {incoming.length > 0 && kind === 'columns' && (
                  <>
                    <MatchSection base={baseInfo} other={incoming[0]} value={match} onChange={setMatch} />
                    {effectiveTarget === INTO_NEW && <UnmatchedSection value={unmatched} baseTitle={baseInfo.title} onChange={setUnmatched} />}
                  </>
                )}

                <AfterMergeSection deleteData={deleteData} onChange={setDeleteData} />
              </div>

              <MergePreviewPane preview={preview} thisTitle={thisInfo.title} byColumn={match.mode === 'column'} />
            </div>

            <MergeNotes errors={errors} warnings={warnings} showDetails={showDetails} onToggle={() => setShowDetails((v) => !v)} />

            <div className="flex shrink-0 items-center justify-end gap-3 border-t p-4">
              <button type="button" onClick={onClose} className="rounded-xl border bg-card px-8 py-2 text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="button" onClick={() => void handleMerge()} disabled={!canMerge} className="btn-primary rounded-xl px-8 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? 'Merging…' : 'Merge Tables'}
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>,
    document.body,
  );
};

export default MergeTablesModal;
