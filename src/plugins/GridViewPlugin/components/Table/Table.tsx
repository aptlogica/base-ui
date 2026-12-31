// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { isLegacyTitleColumn } from '../../../../utils/recordLabel';
import React, { useCallback, useEffect, useMemo, useRef, useState, Suspense, lazy } from 'react';
import { GroupPopover } from '../../../../components/shared/table/GroupPopover';
import { SortPopover } from '../../../../components/shared/table/SortPopover';
import { NewColumnModalPortal } from './modals/NewColumnModalPortal';
import { normalizeFieldType } from '../../../../utils/fieldType';
import { parseApiColumnMeta } from '../../../../components/shared/table/tableUtils';
import { GridRecord as TableData, GridColumn as ColumnConfig } from '../../types/grid.types';
import { FilterPopover } from '../../../../components/shared/table/FilterPopover';
import { FieldsPopover } from '../../../../components/shared/table/FieldsPopover';
import { ContextMenu } from './components/ContextMenu';
import { ColumnContextMenu } from './components/ColumnContextMenu';
import { VirtualizedTableBody } from './components/VirtualizedTableBody';
import { Search } from '../../../../components/shared/table/Search';
import DeleteConfirmModal from '../../../../components/modals/DeleteConfirmModal';
import ReactDOM from 'react-dom';
import { Plus, List, Lock, KeyRound } from 'lucide-react';
import { isAutoUuidColumn, uuidCellProblem } from '../../../../utils/uuid';
import EditRecordModal from '../../../../components/modals/EditRecordModal';
import CreateRecordModal from '../../../../components/modals/CreateRecordModal';
import { NewRowSplitButton } from './components/NewRowSplitButton';
import { buildInitialValuesForEdit } from '../../../../utils/initialValues';
import { useToast } from '../../../../components/common/Toast';
import { apiErrorMessage } from '../../../../utils/apiErrors';
import { sortRowsByDataKey } from '../../../../utils/sortUtils';
import { applyFilters, getDisplayDecimals } from '../../../../utils/filterUtils';
import { useLinkFilterLabels } from '../../../../hooks/useLinkFilterLabels';
import { formatCompactNumber } from '../../../../utils/helpers';
const NewColumnModal = lazy(() =>
  import('../../../../components/modals/NewColumnModal').then(m => ({ default: m.NewColumnModal }))
);
import UpdateFieldConfirmModal from '../../../../components/modals/UpdateFieldConfirmModal';
import { useAllViews, useDuplicateRow, usePrimaryKey, useTableConstraints, useUpsertRow } from '../../../../hooks/useApi';
import { useRequiredKeyFields } from '../../../../hooks/useRequiredKeyFields';
import { useDraftRows, isDraftEditableColumn, isDraftRowId } from '../../hooks/useDraftRows';
import { isEmptyKeyValue } from '../../../../utils/primaryKeyFields';
import { copiedLinkTableIds, isLinkCopied } from '../../../../utils/linkCopy';
import { getFieldTypeIconComponent, getRelationTypeFromField } from '../../../../types/fieldTypes';
import { ColumnDropdown } from './components/ColumnDropdown';
import { Loader } from '../../../../components/ui/Loader';
import { useTableViewConfig, type GroupByItem } from '../../hooks/useTableViewConfig';
import type { SearchField } from '../../../../hooks/useSearch';
import { useFrontendPagination } from '../../../../hooks/useFrontendPagination';
import { useCellEditing } from '../../hooks/useCellEditing';
import { useColumnManagement } from '../../hooks/useColumnManagement';
import { useTableModals } from '../../hooks/useTableModals';
import { useBaseAccess } from '../../../../hooks/useBaseAccess';
import { GridActionsBar } from '../toolbar/GridActionsBar';
import { GridDataOperationModal } from '../modal/GridDataOperationModal';
import { SplitTableModal } from '../modal/SplitTableModal';
import { MergeTablesModal } from '../modal/MergeTablesModal';
import { useNavigate } from 'react-router-dom';
import { useGridDataOperationModal } from '../../hooks/useGridDataOperationModal';

type TableActions = {
  addRow: any;
  insertRowData: any;
  bulkUpdateColumn: any;
  deleteRecord: any;
  bulkDeleteRecords: any;
  updateField: any;
  deleteColumn: any;
  createField: any;
  updateView: any;
  updateRowOrder: any;
};

interface TableProps {
  tableData?: {
    model: any;
    columns: any[];
    records: any[];
    views?: any[];
  };
  viewId?: string;
  onRefresh: () => void;
  // viewConfig?: Record<string, any>;
  actions?: TableActions;
}


// Server code for a record that repeats the values of a unique key
const UNIQUE_KEY_VIOLATION = 'TCN_1012';
const UUID_INVALID_CODE = 'UID_1001';
// Input types treated as text fields for "Enter on last row adds a row"
// Cell types that keyboard navigation only focuses: clicking their trigger would change the value
// (checkbox, rating) or open a modal that keyboard navigation could not close again.
const FOCUS_ONLY_TYPES = new Set(['boolean', 'rating', 'json', 'attachment', 'longText', 'lookup']);
const opensOnKeyboardEdit = (column?: { type?: string; uidt?: string }): boolean =>
  !FOCUS_ONLY_TYPES.has(normalizeFieldType(column?.type || column?.uidt || 'text'));

// Opens a cell's editor/popup: inline fields use a role="button" wrapper, popup fields a plain button
const CELL_EDIT_TRIGGER = '[role="button"], button:not([tabindex="-1"]):not([disabled])';

const TEXT_INPUT_TYPES = new Set(['text', 'number', 'email', 'tel', 'url', 'search']);

// Same id resolution as TableRow, so ids match the rendered data-row-id attribute
const getRecordRowId = (row: TableData): string => String((row as any)?._meta?.id || (row as any)?.id || '');

// --- Keyboard navigation helpers (see handleTableBodyKeyDown) ---

type KeyMove =
  | { action: 'move'; rowIdx: number; colIdx: number }
  | { action: 'create'; colKey: string }
  | { action: 'stay' } // swallow the key, nothing moves
  | { action: 'leave' }; // let the browser handle the key (e.g. Tab out of the grid)

const ARROW_STEPS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const isTypingTarget = (target: HTMLElement): boolean =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
  || target instanceof HTMLSelectElement || target.isContentEditable;

// Left/Right only leave a text input when the caret is at that edge with nothing selected
const isCaretAtEdge = (input: HTMLInputElement, key: string): boolean => {
  const { selectionStart: start, selectionEnd: end, value } = input;
  if (start === null || start !== end) return false;
  return key === 'ArrowLeft' ? start === 0 : start === value.length;
};

// Whether this key press, coming from `target`, should move the grid selection
const shouldNavigate = (e: React.KeyboardEvent, target: HTMLElement): boolean => {
  const { key, shiftKey } = e;
  const isArrow = key.startsWith('Arrow');
  if (key !== 'Enter' && key !== 'Tab' && !isArrow) return false;
  if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (isArrow && shiftKey) return false;

  const isTextInput = target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type);
  if (key === 'Enter') return isTextInput;
  if (!isArrow || !isTypingTarget(target)) return true;
  // In a single-line text input, Up/Down always navigate; Left/Right only at the caret's edge
  if (!isTextInput) return false;
  return key === 'ArrowUp' || key === 'ArrowDown' || isCaretAtEdge(target as HTMLInputElement, key);
};

// The data cell a navigation key came from; portaled popovers are not DOM descendants of a cell, so they yield null
const getKeyboardCell = (e: React.KeyboardEvent): { colKey: string; rowId: string } | null => {
  const target = e.target;
  if (!(target instanceof HTMLElement) || !shouldNavigate(e, target)) return null;
  const colKey = target.closest<HTMLElement>('[data-col-key]')?.dataset.colKey;
  const rowId = target.closest<HTMLElement>('[data-row-id]')?.dataset.rowId;
  return colKey && rowId ? { colKey, rowId } : null;
};

const getNextPosition = (key: string, shiftKey: boolean, rowIdx: number, colIdx: number, colCount: number) => {
  const step = shiftKey ? -1 : 1;
  if (key === 'Enter') return { rowIdx: rowIdx + step, colIdx };
  if (key === 'Tab') {
    const next = colIdx + step;
    if (next >= colCount) return { rowIdx: rowIdx + 1, colIdx: 0 };
    if (next < 0) return { rowIdx: rowIdx - 1, colIdx: colCount - 1 };
    return { rowIdx, colIdx: next };
  }
  const [rowStep, colStep] = ARROW_STEPS[key];
  return { rowIdx: rowIdx + rowStep, colIdx: colIdx + colStep };
};

// Decide what a navigation key does: only data cells take part; at the grid edges Tab/Shift+Tab leave the grid,
// Enter on the last row creates a row, and Shift+Enter/arrows stay put.
const planKeyMove = (
  key: string,
  shiftKey: boolean,
  rowIds: string[],
  colKeys: string[],
  cell: { colKey: string; rowId: string },
): KeyMove => {
  const rowIdx = rowIds.indexOf(cell.rowId);
  const colIdx = colKeys.indexOf(cell.colKey);
  // A cell whose column is not visible can only continue with Enter, from the first column
  if (rowIdx < 0 || colKeys.length === 0 || (colIdx < 0 && key !== 'Enter')) return { action: 'leave' };

  const next = getNextPosition(key, shiftKey, rowIdx, Math.max(colIdx, 0), colKeys.length);
  if (next.rowIdx >= rowIds.length && key === 'Enter') return { action: 'create', colKey: colKeys[next.colIdx] };
  if (next.rowIdx < 0 || next.rowIdx >= rowIds.length) return { action: key === 'Tab' ? 'leave' : 'stay' };
  if (next.colIdx < 0 || next.colIdx >= colKeys.length) return { action: 'stay' };
  return { action: 'move', ...next };
};

export const Table: React.FC<TableProps> = ({
  tableData,
  viewId,
  onRefresh,
  // viewConfig,
  actions,
}) => {
  const toast = useToast();
  const { data: allViews = [] } = useAllViews();
  const [activeCell, setActiveCell] = useState<{ rowId: string; colKey: string } | null>(null);
  const newColumnModalRef = useRef<HTMLDivElement>(null);
  const editModalRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const tableBodyRef = useRef<HTMLDivElement>(null);
  const [tableBodyHeight, setTableBodyHeight] = useState(600); // Default height
  const {
  activeAction,
  isOpen: isGridDataOperationModalOpen,
  openActionModal,
  closeActionModal,
  resetActionModal,
} = useGridDataOperationModal();
  // Split Table has its own dialog: it makes a new table instead of changing columns in this one
  const [isSplitTableOpen, setIsSplitTableOpen] = useState(false);
  const [isMergeTablesOpen, setIsMergeTablesOpen] = useState(false);
  const navigate = useNavigate();
  const handleGridActionSelect = useCallback((action: { id: string }) => {
    if (action.id === 'split_table') {
      setIsSplitTableOpen(true);
      return;
    }
    if (action.id === 'merge_tables') {
      setIsMergeTablesOpen(true);
      return;
    }
    openActionModal(action as Parameters<typeof openActionModal>[0]);
  }, [openActionModal]);

  // Extract IDs from tableData.model
  const tableId = useMemo(() => String(tableData?.model?.id ?? ''), [tableData?.model?.id]);
  // Primary key fields get a key icon in their header; the position matters for composite keys
  const { data: primaryKey } = usePrimaryKey(tableId);
  const primaryKeyColumnIds = useMemo(() => primaryKey?.column_ids ?? [], [primaryKey]);
  const baseId = useMemo(() => String(tableData?.model?.base_id ?? ''), [tableData?.model?.base_id]);

  // Check permissions for read-only access
  const { isBaseReadOnly, canCreateColumn, canDeleteRecord, canUpdateRecord, canCreateRecord, canUpdateColumn, canDeleteColumn } = useBaseAccess(baseId || undefined);

  // Resolve current view and base meta from tableData; allow override via viewConfig
  const currentView = useMemo(() => {
    if (!tableData) return undefined as any;
    const anyTD: any = tableData;

    // If viewId is provided, find the specific view by ID
    if (viewId && Array.isArray(anyTD.views)) {
      const foundView = anyTD.views.find((v: any) => String(v.id) === String(viewId));
      if (foundView) return foundView;
    }

    // Fallback to existing logic
    if (anyTD.view) return anyTD.view;
    if (Array.isArray(anyTD.views) && anyTD.views.length > 0) return anyTD.views[0];
    return undefined;
  }, [tableData, viewId]);

  const effectiveViewId = useMemo(() => {
    return currentView?.id ? String(currentView.id) : undefined;
  }, [currentView]);

  // Effective view meta used to seed/sync local UI state (per-view only)
  const baseMeta = useMemo(() => (currentView?.meta ?? {}), [currentView]);

  // Transform API columns to UI-ready format
  const columns = useMemo(() => {
    if (!tableData?.columns || !Array.isArray(tableData.columns)) return [];

    return tableData.columns
      .slice()
      .sort((a: any, b: any) => (a?.order_index ?? 0) - (b?.order_index ?? 0))
      .map((apiColumn: any): ColumnConfig => {
        const parsedMeta = parseApiColumnMeta(apiColumn.meta);
        const columnName = String(apiColumn.column_name ?? '').toLowerCase();
        const isSystemColumn = (Boolean(apiColumn.system) || columnName === 'id') && !isLegacyTitleColumn(apiColumn);
        return {
          id: apiColumn.id ? String(apiColumn.id) : undefined,
          key: String(apiColumn.column_name ?? apiColumn.title ?? apiColumn.id ?? ''),
          column_name: apiColumn.column_name,
          title: String(apiColumn.title ?? apiColumn.column_name ?? ''),
          type: normalizeFieldType(String(apiColumn.uidt ?? 'text')),
          uidt: apiColumn.uidt,
          width: 235,
          position: apiColumn.order_index ?? 0,
          order_index: apiColumn.order_index ?? 0,
          isSystem: isSystemColumn,
          system: isSystemColumn,
          hidden: Boolean(apiColumn.hidden),
          is_hidden: Boolean(apiColumn.is_hidden),
          description: apiColumn.description || '', // Include description from API
          meta: apiColumn.meta, // Keep original meta for backward compatibility
          config: parsedMeta, // Parsed config for components to use
        };
      });
  }, [tableData?.columns]);

  // Get searchable columns (exclude system fields except the Title of an older table)
  const searchableColumns = useMemo(() => {
    return columns.filter(col => {
      const isSystemField = col.isSystem || col.system;
      return !isSystemField || isLegacyTitleColumn(col);
    });
  }, [columns]);

  const allRecords = useMemo(() => {
    if (!tableData?.records || !Array.isArray(tableData.records)) return [];
    return tableData.records.map((record: any): TableData => {
      const meta = {
        id: String(record.id ?? ''),
        created_at: String(record.created_at ?? ''),
        updated_at: String(record.updated_at ?? ''),
        deleted_at: null as any,
        position: Number(record.position ?? 0),
      };

      // Create data object with all record fields
      const dataObj: Record<string, any> = {};
      Object.keys(record).forEach(key => {
        if (key !== 'id' && key !== 'created_at' && key !== 'updated_at') {
          dataObj[key] = record[key];
        }
      });

      return { id: meta.id, _meta: meta, data: dataObj };
    });
  }, [tableData?.records]); // Full dataset from backend

  // Grid selection/context uses string ids, but record APIs require numeric row ids.
  // Keep a resolver map from any visible id form to internal numeric row id.
  const numericRowIdByAnyId = useMemo(() => {
    const map = new Map<string, number>();

    for (const row of allRecords) {
      const rawId = row?.id;
      const metaId = row?._meta?.id;
      const rawNumeric = Number(rawId);
      const metaNumeric = Number(metaId);
      let numericId: number | null;
      if (Number.isFinite(rawNumeric)) {
        numericId = rawNumeric;
      } else if (Number.isFinite(metaNumeric)) {
        numericId = metaNumeric;
      } else {
        numericId = null;
      }

      if (numericId === null) continue;
      if (rawId !== undefined && rawId !== null) {
        map.set(String(rawId), numericId);
      }
      if (metaId !== undefined && metaId !== null) {
        map.set(String(metaId), numericId);
      }
    }

    return map;
  }, [allRecords]);

  const resolveNumericRowId = useCallback((rowId: string | number | null | undefined): number | null => {
    if (rowId === null || rowId === undefined) return null;
    const key = String(rowId);

    const mapped = numericRowIdByAnyId.get(key);
    if (mapped !== undefined) return mapped;

    const fallback = Number(key);
    return Number.isFinite(fallback) ? fallback : null;
  }, [numericRowIdByAnyId]);

  // Global click handler to remove active cell when clicking outside table rows
  useEffect(() => {
    if (!activeCell) return;

    const handleDocumentClick = (e: MouseEvent) => {
      // Check if the click is inside the table body (rows area)
      if (tableRef?.current?.contains(e.target as Node)) {
        return; // Don't close if inside table rows
      }
      // Also check excluded refs (modals, backdrop)
      for (const ref of [newColumnModalRef, editModalRef, backdropRef]) {
        if (ref?.current?.contains(e.target as Node)) {
          return;
        }
      }
      setActiveCell(null);
    };

    document.addEventListener('click', handleDocumentClick);
    return () => document.removeEventListener('click', handleDocumentClick);
  }, [activeCell, newColumnModalRef, editModalRef, backdropRef]);

  // View configuration hook
  const {
    viewConfigState,
    setViewConfigState,
    searchTerm,
    setSearchTerm,
    selectedSearchField,
    setSelectedSearchField,
    realTimeFilter,
    localFieldConfig,
    visibleColumns,
    handleAddFilter,
    handleRemoveFilter,
    handleUpdateFilter: handleUpdateFilterFromHook,
    handleGroupByChange,
    handleSortChange,
    handleEnsureAllFieldsRegistered,
    handleFieldToggle,
    handleFieldOrderChange,
    updateViewConfigBackend,
  } = useTableViewConfig({
    baseMeta,
    effectiveViewId,
    columns,
    updateViewMutation: actions?.updateView,
    searchableColumns,
    isReadOnly: isBaseReadOnly(),
  });

  // Memoized filter update handler to prevent recreation
  const handleUpdateFilter = useCallback((index: number, updates: Partial<any>) => {
    void handleUpdateFilterFromHook(index, updates);
  }, [handleUpdateFilterFromHook]);

  // Memoized search handler to prevent recreation
  const handleSearch = useCallback((searchTerm: string, selectedField: SearchField | null) => {
    setSearchTerm(searchTerm);
    setSelectedSearchField(selectedField);
  }, [setSearchTerm, setSelectedSearchField]);

  // Table modals hook
  const {
    contextMenu,
    handleContextMenu: originalHandleContextMenu,
    handleCloseContextMenu,
    colMenu,
    handleColContextMenu,
    handleCloseColMenu,
  } = useTableModals();

  // Tables with a custom primary key add rows as drafts: nothing is saved until every key cell has a value,
  // then the draft is inserted (upsert) in one call
  const keyColumnIds = useRequiredKeyFields(tableId, columns);
  const upsertRowMutation = useUpsertRow();
  const duplicateRowMutation = useDuplicateRow(useMemo(() => copiedLinkTableIds(columns), [columns]));
  // Only a copy that waits for its key shows its cells before it is saved, so only then the unique keys are needed
  const { data: uniqueKeys } = useTableConstraints(keyColumnIds.length > 0 ? tableId : '', 'unique');
  const draftRowsState = useDraftRows({
    tableId,
    columns,
    savedRows: allRecords,
    keyColumnIds,
    keyIncludesId: primaryKeyColumnIds.some(id => columns.find(c => String(c.id) === id)?.key === 'id'),
    upsert: upsertRowMutation.mutateAsync,
    duplicate: duplicateRowMutation.mutateAsync,
    onSaved: () => {
      toast.success('Record added', { title: 'Success', duration: 3000 });
      onRefresh?.();
    },
    onError: message => toast.error(message, { title: 'Not saved', duration: 6000 }),
  });
  const { draftRows, invalidCells, addDraft, updateDraft, removeDraft, savedKeyProblem } = draftRowsState;

  // Refreshing the page would lose unsaved drafts, so reload shortcuts (F5, Ctrl/Cmd+R) open our own confirm modal
  const [reloadConfirmOpen, setReloadConfirmOpen] = useState(false);
  useEffect(() => {
    if (draftRows.length === 0) return undefined;
    const interceptReload = (e: KeyboardEvent) => {
      const isReload = e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r');
      if (!isReload) return;
      e.preventDefault();
      setReloadConfirmOpen(true);
    };
    // Capture phase so cell editors that stop key propagation can't let the shortcut through to the browser
    globalThis.addEventListener('keydown', interceptReload, true);
    return () => {
      globalThis.removeEventListener('keydown', interceptReload, true);
    };
  }, [draftRows.length]);

  const handleConfirmReload = useCallback(() => {
    globalThis.location.reload();
  }, []);

  // Edit record modal state
  const [isEditRecordModalOpen, setIsEditRecordModalOpen] = useState(false);
  // "New row - Form" modal state
  const [isCreateRecordModalOpen, setIsCreateRecordModalOpen] = useState(false);
  // Existing record shown in the "New row - Form" via Previous / Next; null shows the blank new-row form
  const [formRecordId, setFormRecordId] = useState<string | null>(null);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  const openEditRecordModal = useCallback((rowId: string) => {
    if (isDraftRowId(rowId)) {
      handleCloseContextMenu();
      toast.info?.('Fill in the primary key cells to save this record first.', { title: 'Not saved yet' });
      return;
    }
    setSelectedRecordId(rowId);
    setIsEditRecordModalOpen(true);
    handleCloseContextMenu();
  }, [handleCloseContextMenu, toast]);

  const closeEditRecordModal = useCallback(() => {
    setIsEditRecordModalOpen(false);
    setSelectedRecordId(null);
  }, []);

  // Wrap handleContextMenu to prevent opening for readonly users.
  // Multi-select is supported with delete-only action.
  const handleContextMenu = useCallback((e: React.MouseEvent, rowId: string) => {
    if (isBaseReadOnly() || !canCreateRecord()) {
      e.preventDefault();
      e.stopPropagation();
      return; // Don't show context menu for readonly users
    }
    originalHandleContextMenu(e, rowId);
  }, [isBaseReadOnly, canCreateRecord, originalHandleContextMenu]);

  // Column management hook
  const {
    isColumnModalOpen,
    setIsColumnModalOpen,
    editColumn,
    editColumnIndex,
    editModalOpen,
    setEditModalOpen,
    editModalPosition,
    deleteConfirmModalOpen,
    setDeleteConfirmModalOpen,
    columnToDelete,
    updateFieldConfirmModalOpen,
    setUpdateFieldConfirmModalOpen,
    setPendingEditColumnChanges,
    dragColumnIndex,
    hoverColumnIndex,
    handleAddColumn,
    handleEditColumn: handleEditColumnFromHook,
    handleSaveEditColumn,
    handleConfirmUpdateField,
    handleDeleteColumn,
    handleConfirmDeleteColumn,
    handleColumnDragStart: handleColumnDragStartFromHook,
    handleColumnDragEnter: handleColumnDragEnterFromHook,
    handleColumnDragEnd: handleColumnDragEndFromHook,
    setEditColumn,
    setEditColumnIndex,
    formulaUsageWarning,
    setFormulaUsageWarning,
  } = useColumnManagement({
    tableId,
    baseId,
    columns,
    allViews,
    tableData,
    actions,
    onRefresh,
    toast,
    updateViewConfigBackend,
    viewConfigState,
    setViewConfigState,
  });

  const canReorderColumns = useMemo(() => !isBaseReadOnly() && canUpdateColumn(), [isBaseReadOnly, canUpdateColumn]);

  // TanStack Query hooks - Mutations provided by data layer hook
  const deleteRecordMutation = actions?.deleteRecord;
  const bulkDeleteRecordsMutation = actions?.bulkDeleteRecords;
  const addRowMutation = actions?.addRow;

  // Track expanded groups for expand/collapse functionality
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  // Refs
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const addColumnButtonRef = useRef<HTMLButtonElement | null>(null);
  const [openColumnDropdownIndex, setOpenColumnDropdownIndex] = useState<number | null>(null);
  const dragPinnedStateRef = useRef<boolean | null>(null);

  // Static column widths (no resize). Prefer view meta widths, else column.width, else 235.
  const columnWidths = useMemo(() => {
    return (visibleColumns || []).map((c) => {
      const widthKey = String(c.id || c.key);
      const fromView = viewConfigState.columnWidths?.[widthKey] ?? viewConfigState.columnWidths?.[c.key];

      let width = 235;

      if (typeof c.width === 'number') {
        width = c.width;
      }

      if (typeof fromView === 'number') {
        width = fromView;
      }

      return width;
    });
  }, [visibleColumns, viewConfigState.columnWidths]);

  // Keep only first visible column pinned by default (Noco-like behavior)
  const pinnedColumnIds = useMemo(() => {
    const firstVisibleColumn = visibleColumns?.[0];
    if (!firstVisibleColumn) return [];
    return [String(firstVisibleColumn.id || firstVisibleColumn.key)];
  }, [visibleColumns]);

  const pinnedColumnIdSet = useMemo(() => new Set(pinnedColumnIds), [pinnedColumnIds]);

  const pinnedColumnOffsets = useMemo(() => {
    const offsets: Record<string, number> = {};
    let currentLeft = 48; // row selector column width
    const pinnedSet = new Set(pinnedColumnIds);

    visibleColumns.forEach((column, index) => {
      const columnIdentity = String(column.id || column.key);
      if (!pinnedSet.has(columnIdentity)) {
        return;
      }
      offsets[columnIdentity] = currentLeft;
      currentLeft += columnWidths[index] ?? 235;
    });

    return offsets;
  }, [visibleColumns, columnWidths, pinnedColumnIds]);

  const lastPinnedColumnId = useMemo(() => {
    let lastPinnedId: string | null = null;
    const pinnedSet = new Set(pinnedColumnIds);
    visibleColumns.forEach((column) => {
      const columnIdentity = String(column.id || column.key);
      if (pinnedSet.has(columnIdentity)) {
        lastPinnedId = columnIdentity;
      }
    });
    return lastPinnedId;
  }, [visibleColumns, pinnedColumnIds]);


  // Memoize minimal columns for sorting (only recreates when visibleColumns change)
  const minimalColumnsForSorting = useMemo(() => {
    return visibleColumns.map(c => ({ key: c.key, type: String(c.type) }));
  }, [visibleColumns]);

  // The text of the linked rows, for the filters on link fields
  const linkFilterLabels = useLinkFilterLabels(columns, realTimeFilter ? [...viewConfigState.filters, realTimeFilter] : viewConfigState.filters);

  // This ensures filters/search work on entire dataset, not just loaded page
  const filteredAndSortedData = useMemo(() => {
    // Start with ALL records (full dataset from backend)
    let result = [...allRecords];

    // Apply search filtering
    if (searchTerm.trim() && selectedSearchField?.key) {
      const lowerSearchTerm = searchTerm.toLowerCase();
      const decimals = getDisplayDecimals(columns.find(c => c.key === selectedSearchField.key));
      result = result.filter(row => {
        // Search in specific field
        const value = row.data?.[selectedSearchField?.key] ?? (row as any)[selectedSearchField?.key];
        if (value?.toString().toLowerCase().includes(lowerSearchTerm)) return true;
        // A decimal column is also searched as it is shown (73.09 in a one-decimal column is 73.1)
        const n = Number(value);
        const isNumeric = decimals !== null && value !== null && value !== undefined && value !== '' && !Number.isNaN(n);
        return isNumeric && n.toFixed(decimals).includes(lowerSearchTerm);
      });
    }

    // Combine saved filters with real-time filter if it exists
    const allFilters = realTimeFilter
      ? [...viewConfigState.filters, realTimeFilter]
      : viewConfigState.filters;

    // Apply all filters at once
    if (allFilters.length > 0) {
      result = applyFilters(result, allFilters, columns, linkFilterLabels);
    }

    // Apply sorting using shared util for consistency
    if (viewConfigState.sorts.length > 0) {
      result = sortRowsByDataKey(minimalColumnsForSorting, viewConfigState.sorts as any, result);
    }


    return result;
  }, [
    allRecords,
    viewConfigState.filters,
    viewConfigState.sorts,
    searchTerm,
    selectedSearchField,
    columns,
    realTimeFilter,
    linkFilterLabels,
    minimalColumnsForSorting // Memoized columns for sorting
  ]);

  // Grouping logic
  const groupedData = useMemo(() => {
    if (!viewConfigState.groupBy.length) return null;

    // Recursive grouping function
    const groupRows = (rows: TableData[], groupByItems: GroupByItem[], level: number = 0): any[] => {
      if (level >= groupByItems.length) return rows;

      const currentGroup = groupByItems[level];
      const groups: { [key: string]: TableData[] } = {};

      rows.forEach(row => {
        const value = row.data && currentGroup.column in row.data ? row.data[currentGroup.column] : '';
        const key = Array.isArray(value) ? value.join(', ') : String(value || '(Empty)');
        if (!groups[key]) groups[key] = [];
        groups[key].push(row);
      });

      // Sort group keys (groups themselves are sorted by group direction)
      let groupKeys = Object.keys(groups);
      groupKeys.sort((a, b) => {
        if (a === '(Empty)') return 1;
        if (b === '(Empty)') return -1;
        return currentGroup.direction === 'desc' ? b.localeCompare(a) : a.localeCompare(b);
      });

      // Note: Rows within each group are already sorted from filteredAndSortedData
      return groupKeys.map(key => ({
        groupValue: key,
        groupColumn: currentGroup.column,
        groupDirection: currentGroup.direction,
        level: level,
        rows: level < groupByItems.length - 1 ? groupRows(groups[key], groupByItems, level + 1) : groups[key]
      }));
    };

    // Use already-sorted data - this ensures rows within groups respect sort settings
    return groupRows(filteredAndSortedData, viewConfigState.groupBy);
  }, [filteredAndSortedData, viewConfigState.groupBy]);

  const totalTableWidth = useMemo(() => {
    return 48 + columnWidths.reduce((sum, w) => sum + w, 0) + 48;
  }, [columnWidths]);

  const {
    allLoadedData: paginatedData,
    loadNextPage,
    hasMore,
    isLoadingMore,
  } = useFrontendPagination({
    data: filteredAndSortedData,
    pageSize: 30,
    initialPage: 1,
  });

  // A failed cell save (e.g. the value breaks a unique key) shows the server's reason and
  // remounts that cell, so it shows the saved value again instead of what was typed
  const [cellResets, setCellResets] = useState<Record<string, number>>({});
  const [saveErrorCells, setSaveErrorCells] = useState<Set<string>>(() => new Set());
  const saveErrorTimeouts = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const handleCellSaveError = useCallback(({ rowId, columnKey, error }: { rowId: string; columnKey: string; error: unknown }) => {
    const { message, code } = (error ?? {}) as { message?: string; code?: string };
    // TCN_1012: the value repeats a unique key (Settings > Unique Key); UID_1001: not a valid UUID
    let title = 'Not saved';
    if (code === UNIQUE_KEY_VIOLATION) title = 'Duplicate value not allowed';
    else if (code === UUID_INVALID_CODE) title = 'Invalid UUID';
    toast.error(apiErrorMessage(error, message || 'The value could not be saved'), { title, duration: 5000 });
    const cellKey = `${rowId}-${columnKey}`;
    setCellResets(prev => ({ ...prev, [cellKey]: (prev[cellKey] ?? 0) + 1 }));
    // Box the cell in red while the toast is shown
    setSaveErrorCells(prev => new Set(prev).add(cellKey));
    clearTimeout(saveErrorTimeouts.current.get(cellKey));
    saveErrorTimeouts.current.set(cellKey, setTimeout(() => {
      saveErrorTimeouts.current.delete(cellKey);
      setSaveErrorCells(prev => {
        const next = new Set(prev);
        next.delete(cellKey);
        return next;
      });
    }, 5000));
    // Reload the saved values (e.g. after a duplicate or empty primary key)
    onRefresh?.();
  }, [toast, onRefresh]);

  useEffect(() => {
    const timeouts = saveErrorTimeouts.current;
    return () => timeouts.forEach(clearTimeout);
  }, []);

  const { handleCellChange } = useCellEditing({
    data: paginatedData,
    columns,
    tableId,
    insertRowDataMutation: actions?.insertRowData,
    bulkUpdateColumnMutation: actions?.bulkUpdateColumn,
    onRecordsUpdate: () => { },
    onSaveError: handleCellSaveError,
  });

  // Drafts are shown after the saved rows (in their own group when the grid is grouped)
  const rowsWithDrafts = useMemo(() => (draftRows.length ? [...paginatedData, ...draftRows] : paginatedData), [paginatedData, draftRows]);
  const DRAFT_GROUP = { groupColumn: '__drafts', groupValue: 'New records' };
  const groupedDataWithDrafts = useMemo(() => {
    if (!groupedData || draftRows.length === 0) return groupedData;
    return [...groupedData, { ...DRAFT_GROUP, groupDirection: 'asc', level: 0, rows: draftRows }];
  }, [groupedData, draftRows]);
  const expandedGroupsWithDrafts = useMemo(() => {
    if (!groupedData || draftRows.length === 0) return expandedGroups;
    return new Set([...expandedGroups, `${DRAFT_GROUP.groupColumn}-${DRAFT_GROUP.groupValue}-0`]);
  }, [groupedData, draftRows.length, expandedGroups]);

  // Draft cells stay in the browser. On saved rows a primary key cell is checked before it is sent: an empty
  // value or one that repeats another row's key is not saved; the cell is boxed in red and shows the saved value.
  const handleGridCellChange = useCallback((rowId: string, columnKey: string, value: any) => {
    // A manual UUID cell only takes a valid UUID; anything else is refused the same way, on drafts too
    const uuidProblem = uuidCellProblem(columns.find(c => c.key === columnKey), value);
    if (uuidProblem) {
      handleCellSaveError({ rowId, columnKey, error: { message: uuidProblem, code: UUID_INVALID_CODE } });
      return;
    }
    if (isDraftRowId(rowId)) {
      updateDraft(rowId, columnKey, value);
      return;
    }
    const problem = savedKeyProblem(rowId, columnKey, value);
    if (problem) {
      handleCellSaveError({ rowId, columnKey, error: { message: problem, code: isEmptyKeyValue(value) ? 'PKY_1007' : 'PKY_1008' } });
      return;
    }
    void handleCellChange(rowId, columnKey, value);
  }, [columns, updateDraft, savedKeyProblem, handleCellSaveError, handleCellChange]);

  // Measure table body container height
  useEffect(() => {
    const element = tableRef.current;
    if (!element) return;

    const updateHeight = () => {
      const containerHeight = element.clientHeight;
      const headerHeight = headerRef.current?.clientHeight || 35;
      const footerHeight = 48; // Footer is fixed at bottom
      const addRowButtonHeight = 40;
      const availableHeight = containerHeight - headerHeight - footerHeight - addRowButtonHeight;
      setTableBodyHeight(Math.max(200, availableHeight)); // Minimum 200px
    };

    // Initial measurement
    updateHeight();

    // Observe resize
    const resizeObserver = new ResizeObserver(updateHeight);
    resizeObserver.observe(element);

    // Also listen to window resize
    window.addEventListener('resize', updateHeight);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateHeight);
    };
  }, [paginatedData.length, columnWidths.length]); // Track paginated data length

  // Toggle selection for a single row
  const handleRowSelect = useCallback((rowId: string, selected: boolean) => {
    setSelectedRows(prev => {
      const newSet = new Set(prev);
      if (selected) {
        newSet.add(rowId);
      } else {
        newSet.delete(rowId);
      }
      return newSet;
    });
  }, []);

  // Select or clear all rows currently visible in the filtered set
  const visibleRowIds = useMemo(
    () =>
      paginatedData
        .map(row => (row._meta && typeof row._meta.id === 'string') ? row._meta.id : '')
        .filter(Boolean),
    [paginatedData]
  );

  const handleSelectAll = useCallback((selected: boolean) => {
    if (selected) {
      setSelectedRows(new Set(visibleRowIds));
    } else {
      setSelectedRows(prev => {
        const next = new Set(prev);
        visibleRowIds.forEach(id => next.delete(id));
        return next;
      });
    }
  }, [visibleRowIds]);

  // Add a new row via mutation; list refresh is handled via onRefresh/react-query
  const addNewRow = useCallback(async (): Promise<boolean> => {
    // Custom key: add a draft in the grid; it is inserted once its key cells are filled in
    if (draftRowsState.enabled) {
      addDraft();
      return false;
    }
    try {
      if (!addRowMutation) return false;

      await addRowMutation.mutateAsync({ model_id: tableId });

      toast.success('Row added', { title: 'Success', duration: 3000 });
      onRefresh?.();
      return true;
    } catch (err) {
      console.error('Failed to add row', err);
      toast.error(apiErrorMessage(err, 'Failed to add row'), { title: 'Error', duration: 3500 });
      return false;
    }
  }, [addRowMutation, tableId, toast, onRefresh, draftRowsState.enabled, addDraft]);

  // Pressing Enter in a text field of the last row creates a new row; once that row
  // shows up in the data, its first cell is activated and opened for editing.
  const pendingNewRowRef = useRef<{ previousRowIds: Set<string>; colKey?: string } | null>(null);
  // Cell to focus; `edit` opens it for editing, `rowIndex` (ungrouped data) helps scroll it into the virtualized window
  const [newRowFocusTarget, setNewRowFocusTarget] = useState<{ rowId: string; colKey: string; edit: boolean; rowIndex?: number } | null>(null);

  // Add a row and, once it shows up in the data, open its first cell for editing
  const addNewRowAndFocus = useCallback(() => {
    if (pendingNewRowRef.current) return;
    if (!groupedData) {
      pendingNewRowRef.current = { previousRowIds: new Set(allRecords.map(row => getRecordRowId(row))) };
    }
    void addNewRow().then((created) => {
      if (!created) pendingNewRowRef.current = null;
    });
  }, [groupedData, allRecords, addNewRow]);

  // Enter on the last row creates a row through the usual flow, only when creation is allowed
  const createRowAfterLast = useCallback((colKey: string) => {
    if (pendingNewRowRef.current || groupedData || hasMore) return;
    if (isBaseReadOnly() || !canCreateRecord()) return;
    pendingNewRowRef.current = { previousRowIds: new Set(allRecords.map(row => getRecordRowId(row))), colKey };
    void addNewRow().then((created) => {
      if (!created) pendingNewRowRef.current = null;
    });
  }, [groupedData, hasMore, isBaseReadOnly, canCreateRecord, allRecords, addNewRow]);

  // Excel-like keyboard navigation:
  //  - Enter / Shift+Enter (in a text input): edit the same column of the next / previous row;
  //    on the last row, Enter creates a row through the usual flow when creation is allowed
  //  - Tab / Shift+Tab: edit the next / previous cell, wrapping across rows
  //  - Arrow keys: move between cells without editing (inside a text input only Up/Down, or Left/Right at the caret's edge)
  // Only data cells take part; the row-number/checkbox and add-column cells are skipped.
  // At the grid edges Tab/Shift+Tab leave the grid; Enter/Shift+Enter/arrows stay put.
  const handleTableBodyKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const cell = getKeyboardCell(e);
    if (!cell) return;

    const colKeys = (visibleColumns ?? []).map(col => col.key);
    const rowIds = groupedData
      ? Array.from(tableRef.current?.querySelectorAll<HTMLElement>('[data-row-id]') ?? []).map(el => el.dataset.rowId ?? '')
      : paginatedData.map(getRecordRowId);
    const move = planKeyMove(e.key, e.shiftKey, rowIds, colKeys, cell);
    if (move.action === 'leave') return;

    e.preventDefault();
    if (move.action === 'create') createRowAfterLast(move.colKey);
    if (move.action !== 'move') return;

    // Close any popup left open on the cell being left, as a click elsewhere would
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    const nextColKey = colKeys[move.colIdx];
    const edit = !e.key.startsWith('Arrow') && opensOnKeyboardEdit(visibleColumns?.find(col => col.key === nextColKey));
    setActiveCell({ rowId: rowIds[move.rowIdx], colKey: nextColKey });
    setNewRowFocusTarget({ rowId: rowIds[move.rowIdx], colKey: nextColKey, edit, rowIndex: groupedData ? undefined : move.rowIdx });
  }, [groupedData, paginatedData, visibleColumns, createRowAfterLast]);

  // Resolve the pending new row once the refreshed records include it
  useEffect(() => {
    const pending = pendingNewRowRef.current;
    if (!pending) return;

    const newRow = allRecords.find(row => !pending.previousRowIds.has(getRecordRowId(row)));
    if (!newRow) return;
    const newRowId = getRecordRowId(newRow);

    // Hidden by the current filter/search: nothing to focus
    if (!filteredAndSortedData.some(row => getRecordRowId(row) === newRowId)) {
      pendingNewRowRef.current = null;
      return;
    }
    // Not loaded yet by frontend pagination: load the next page and try again
    if (!paginatedData.some(row => getRecordRowId(row) === newRowId)) {
      if (hasMore) loadNextPage();
      return;
    }

    pendingNewRowRef.current = null;
    const colKey = pending.colKey ?? visibleColumns?.[0]?.key;
    if (!colKey) return;
    setActiveCell({ rowId: newRowId, colKey });
    setNewRowFocusTarget({ rowId: newRowId, colKey, edit: opensOnKeyboardEdit(visibleColumns?.find(col => col.key === colKey)) });
  }, [allRecords, filteredAndSortedData, paginatedData, hasMore, loadNextPage, visibleColumns]);

  // Scroll the new row into view and put its first cell into edit mode
  useEffect(() => {
    if (!newRowFocusTarget) return;
    const container = tableRef.current;
    if (!container) return;

    const selector = `[data-row-id="${CSS.escape(newRowFocusTarget.rowId)}"] [data-col-key="${CSS.escape(newRowFocusTarget.colKey)}"]`;
    let frame = 0;
    let attempts = 0;

    const focusCell = () => {
      const cell = container.querySelector<HTMLElement>(selector);
      if (cell) {
        cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        // Field components enter edit mode on click of their [role="button"] wrapper
        const editTrigger = cell.querySelector<HTMLElement>(CELL_EDIT_TRIGGER);
        (editTrigger ?? cell).focus();
        if (newRowFocusTarget.edit) editTrigger?.click();
        setNewRowFocusTarget(null);
        return;
      }
      if (attempts >= 10) {
        setNewRowFocusTarget(null);
        return;
      }
      // Row is not rendered by the virtualizer yet: scroll to it, or to the bottom for a new (last) row
      if (attempts === 0) {
        container.scrollTop = newRowFocusTarget.rowIndex === undefined
          ? container.scrollHeight
          : Math.max(0, newRowFocusTarget.rowIndex * 40 - container.clientHeight / 2);
      }
      attempts++;
      frame = requestAnimationFrame(focusCell);
    };

    frame = requestAnimationFrame(focusCell);
    return () => cancelAnimationFrame(frame);
  }, [newRowFocusTarget]);

  // Delete a row by id (memoized to prevent recreation)
  const handleDelete = useCallback(async (rowId: string) => {
    // A draft was never saved: just drop it
    if (isDraftRowId(rowId)) {
      removeDraft(rowId);
      return;
    }
    try {
      const numericRowId = resolveNumericRowId(rowId);
      if (!tableId || numericRowId === null) {
        toast.error('Unable to delete record: invalid row id', { title: 'Error' });
        return;
      }
      await deleteRecordMutation.mutateAsync({ model_id: String(tableId), row_id: numericRowId });

      // We don't update local state directly; records will be refetched via react-query
      toast.success('1 row deleted', { title: 'Success' });
      try { onRefresh?.(); } catch { }
    } catch (err) {
      console.error('[Delete] Failed to delete record:', rowId, err);
      // The server's reason, e.g. an error raised by a trigger on the table
      const reason = err instanceof Error && err.message ? err.message : 'Please try again.';
      toast.error(reason, { title: 'Failed to delete record', duration: 6000 });
    }
  }, [deleteRecordMutation, tableId, toast, onRefresh, resolveNumericRowId, removeDraft]);

  // Bulk delete selected rows
  const handleBulkDelete = useCallback(async () => {
    if (selectedRows.size === 0 || !tableId || !bulkDeleteRecordsMutation) {
      return;
    }

    // Selected drafts were never saved: just drop them
    const selectedDrafts = Array.from(selectedRows).filter(isDraftRowId);
    selectedDrafts.forEach(removeDraft);
    if (selectedDrafts.length === selectedRows.size) {
      setSelectedRows(new Set());
      return;
    }

    try {
      // Convert selected row IDs to numeric IDs
      const rowIds: number[] = [];
      for (const rowId of selectedRows) {
        if (isDraftRowId(rowId)) continue;
        const numericRowId = resolveNumericRowId(rowId);
        // Several ids of the same row (e.g. its key and its record id) must not count twice
        if (numericRowId !== null && !rowIds.includes(numericRowId)) {
          rowIds.push(numericRowId);
        }
      }

      if (rowIds.length === 0) {
        toast.error('No valid rows selected for deletion', { title: 'Error' });
        return;
      }

      const result: any = await bulkDeleteRecordsMutation.mutateAsync({
        model_id: String(tableId),
        row_ids: rowIds
      });
      // Report what the server deleted; fall back to what was sent
      const reported = Number(result?.data?.deleted_count ?? result?.deleted_count);
      const deletedCount = Number.isFinite(reported) ? reported : rowIds.length;

      // Clear selection after successful deletion
      setSelectedRows(new Set());

      toast.success(`${deletedCount} row${deletedCount === 1 ? '' : 's'} deleted`, { title: 'Success' });
      try { onRefresh?.(); } catch { }
    } catch (err) {
      console.error('[Bulk Delete] Failed to delete records:', err);
      toast.error('Failed to delete records. Please try again.', { title: 'Error' });
    }
  }, [selectedRows, tableId, bulkDeleteRecordsMutation, toast, onRefresh, setSelectedRows, resolveNumericRowId, removeDraft]);

  const selectedRecordApiId = useMemo(() => {
    const resolvedId = resolveNumericRowId(selectedRecordId);
    if (resolvedId !== null) return String(resolvedId);
    return selectedRecordId || '';
  }, [resolveNumericRowId, selectedRecordId]);

  // "New row - Form" navigation: the form opens blank (formRecordId null); Previous / Next step through the
  // saved records in the grid's current filter and sort order, and Next past the last record returns to the blank form
  const formRecordIds = useMemo(
    () => filteredAndSortedData.map(row => String(row.id)).filter(id => !isDraftRowId(id)),
    [filteredAndSortedData]
  );
  const formRecordIndex = formRecordId === null ? -1 : formRecordIds.indexOf(formRecordId);
  const formRecordApiId = useMemo(() => {
    const resolvedId = resolveNumericRowId(formRecordId);
    if (resolvedId !== null) return String(resolvedId);
    return formRecordId || '';
  }, [resolveNumericRowId, formRecordId]);

  const closeRecordForm = useCallback(() => {
    setIsCreateRecordModalOpen(false);
    setFormRecordId(null);
  }, []);

  // The cells a copy shows before it is saved. Key fields stay empty, like in the copy the server makes.
  const copiedCells = useCallback((rowId: number | string): Record<string, unknown> => {
    const source = allRecords.find(row => String(row._meta?.id ?? row.id) === String(rowId))?.data ?? {};
    const keyIds = new Set([
      ...primaryKeyColumnIds.map(String),
      ...(uniqueKeys ?? []).filter(key => key.status === 'ok').flatMap(key => key.columns.map(c => String(c.id))),
    ]);
    // Links are copied only on tables with a number Id
    const isCopiedLink = (col: ColumnConfig) => typeof rowId === 'number' && isLinkCopied(col);
    const isCopied = (col: ColumnConfig) => !keyIds.has(String(col.id)) && !isAutoUuidColumn(col)
      && (!col.isSystem || isLegacyTitleColumn(col)) && (col.uidt === 'attachment' || isCopiedLink(col) || isDraftEditableColumn(col));
    return Object.fromEntries(columns.filter(isCopied).map(col => [col.key, source[col.key]]));
  }, [allRecords, columns, primaryKeyColumnIds, uniqueKeys]);

  // Duplicate record: the server adds the copy, so every value arrives as it is stored
  const duplicatingRef = useRef(false);
  const handleDuplicateRecord = useCallback(async (sourceRecordId: string | null) => {
    if (!sourceRecordId || duplicatingRef.current) return;
    if (isDraftRowId(sourceRecordId)) {
      toast.info?.('Fill in the primary key cells to save this record first.', { title: 'Not saved yet' });
      return;
    }
    // The Id of a table can also be a UUID, which is sent as it is
    const rowId = resolveNumericRowId(sourceRecordId) ?? sourceRecordId;
    closeEditRecordModal();
    closeRecordForm();
    // Custom key: the copy waits in the grid as a draft until its own key is typed
    if (draftRowsState.enabled) {
      const draftId = addDraft({ rowId, values: copiedCells(rowId) });
      const keyColumn = visibleColumns.find(col => keyColumnIds.includes(String(col.id)));
      if (keyColumn) {
        setActiveCell({ rowId: draftId, colKey: keyColumn.key });
        setNewRowFocusTarget({ rowId: draftId, colKey: keyColumn.key, edit: opensOnKeyboardEdit(keyColumn) });
      }
      toast.info?.('Fill in the primary key to save the copy.', { title: 'Not saved yet' });
      return;
    }
    duplicatingRef.current = true;
    try {
      await duplicateRowMutation.mutateAsync({ model_id: String(tableId), row_id: rowId });
      toast.success('Record duplicated successfully', { title: 'Success', duration: 3000 });
      onRefresh?.();
    } catch (err) {
      console.error('Failed to duplicate record', err);
      toast.error(apiErrorMessage(err, 'Failed to duplicate record'), { title: 'Error', duration: 5000 });
    } finally {
      duplicatingRef.current = false;
    }
  }, [tableId, duplicateRowMutation, resolveNumericRowId, draftRowsState.enabled, addDraft, copiedCells, visibleColumns, keyColumnIds, closeEditRecordModal, closeRecordForm, toast, onRefresh]);

  const showPreviousFormRecord = useCallback(() => {
    if (formRecordIds.length === 0) return;
    // From the blank form (or a record no longer in the grid) go to the last record
    const nextIndex = formRecordIndex === -1 ? formRecordIds.length - 1 : formRecordIndex - 1;
    if (nextIndex >= 0) setFormRecordId(formRecordIds[nextIndex]);
  }, [formRecordIds, formRecordIndex]);

  const showNextFormRecord = useCallback(() => {
    const nextIndex = formRecordIndex + 1;
    setFormRecordId(formRecordIndex !== -1 && nextIndex < formRecordIds.length ? formRecordIds[nextIndex] : null);
  }, [formRecordIds, formRecordIndex]);

  // "Edit record" navigation: Previous / Next step through the saved records in the grid's current filter and sort order
  const selectedRecordIndex = selectedRecordId === null ? -1 : formRecordIds.indexOf(selectedRecordId);

  const showPreviousEditRecord = useCallback(() => {
    if (selectedRecordIndex > 0) setSelectedRecordId(formRecordIds[selectedRecordIndex - 1]);
  }, [formRecordIds, selectedRecordIndex]);

  const showNextEditRecord = useCallback(() => {
    if (selectedRecordIndex !== -1 && selectedRecordIndex < formRecordIds.length - 1) setSelectedRecordId(formRecordIds[selectedRecordIndex + 1]);
  }, [formRecordIds, selectedRecordIndex]);

  // Horizontal auto-scroll while dragging a column near the left/right edge of the grid
  const autoScrollRaf = useRef<number | null>(null);
  const autoScrollSpeed = useRef(0);

  const stopAutoScroll = useCallback(() => {
    autoScrollSpeed.current = 0;
    if (autoScrollRaf.current !== null) {
      cancelAnimationFrame(autoScrollRaf.current);
      autoScrollRaf.current = null;
    }
  }, []);

  const handleDragAutoScroll = useCallback((clientX: number) => {
    const el = tableRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const EDGE = 80;
    const MAX = 25;
    if (clientX < rect.left + EDGE) {
      autoScrollSpeed.current = -MAX * (1 - Math.max(clientX - rect.left, 0) / EDGE);
    } else if (clientX > rect.right - EDGE) {
      autoScrollSpeed.current = MAX * (1 - Math.max(rect.right - clientX, 0) / EDGE);
    } else {
      autoScrollSpeed.current = 0;
    }
    if (autoScrollSpeed.current !== 0 && autoScrollRaf.current === null) {
      const tick = () => {
        if (autoScrollSpeed.current === 0) {
          autoScrollRaf.current = null;
          return;
        }
        el.scrollLeft += autoScrollSpeed.current;
        autoScrollRaf.current = requestAnimationFrame(tick);
      };
      autoScrollRaf.current = requestAnimationFrame(tick);
    }
  }, []);

  useEffect(() => stopAutoScroll, [stopAutoScroll]);

  // Column drag and drop handler wrapper (uses hook's handleColumnDragEnd with proper params)
  const handleColumnDragStart = useCallback((index: number) => {
    if (!canReorderColumns) return;
    const draggedColumn = visibleColumns[index];
    const draggedColumnIdentity = String(draggedColumn?.id || draggedColumn?.key || '');
    dragPinnedStateRef.current = pinnedColumnIdSet.has(draggedColumnIdentity);
    handleColumnDragStartFromHook(index, visibleColumns);
  }, [canReorderColumns, handleColumnDragStartFromHook, visibleColumns, pinnedColumnIdSet]);

  const handleColumnDragEnter = useCallback((index: number) => {
    if (!canReorderColumns) return;
    const sourceIsPinned = dragPinnedStateRef.current;
    if (sourceIsPinned === null) return;
    const targetColumn = visibleColumns[index];
    const targetIdentity = String(targetColumn?.id || targetColumn?.key || '');
    const targetIsPinned = pinnedColumnIdSet.has(targetIdentity);
    // Prevent crossing pinned/unpinned boundaries; reorder only within same group.
    if (targetIsPinned !== sourceIsPinned) return;
    handleColumnDragEnterFromHook(index);
  }, [canReorderColumns, handleColumnDragEnterFromHook, visibleColumns, pinnedColumnIdSet]);

  const handleColumnDragEnd = useCallback(async () => {
    stopAutoScroll();
    try {
      if (!canReorderColumns) return;
      await handleColumnDragEndFromHook(
        visibleColumns,
        localFieldConfig,
        effectiveViewId,
        baseMeta,
        actions?.updateView,
        handleFieldOrderChange
      );
    } finally {
      dragPinnedStateRef.current = null;
    }
  }, [canReorderColumns, stopAutoScroll, handleColumnDragEndFromHook, visibleColumns, localFieldConfig, effectiveViewId, baseMeta, actions?.updateView, handleFieldOrderChange]);

  // Wrapper for handleEditColumn to use hook's version
  const handleEditColumn = useCallback((col: ColumnConfig, index: number, event?: { target: HTMLElement }) => {
    handleEditColumnFromHook(col, index, event);
  }, [handleEditColumnFromHook]);

  const isAllRowsSelected = visibleRowIds.length > 0 && visibleRowIds.every(id => selectedRows.has(id));
  const isSomeRowsSelected = visibleRowIds.some(id => selectedRows.has(id)) && !isAllRowsSelected;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = isSomeRowsSelected;
    }
  }, [isSomeRowsSelected]);

  const getColumnHeaderClassName = useCallback((column: ColumnConfig, index: number) => {
    const isEditing = editModalOpen && editColumnIndex === index;
    const isNew = (column as any).isNew !== undefined && (column as any).isNew;
    const isLocked = column.isSystem || isAutoUuidColumn(column);
    const isDragging = dragColumnIndex === index;
    const isHovering = hoverColumnIndex === index;
    return [
      'relative shrink-0 bg-gray-100 border-b group border-r border-secondary',
      isEditing ? 'overflow-visible' : 'overflow-hidden',
      isLocked ? 'bg-readonly-header!' : '',
      isNew ? 'ring-2 ring-yellow-300 bg-yellow-50' : '',
      isDragging ? 'opacity-50' : '',
      isHovering ? 'bg-blue-50' : ''
    ].filter(Boolean).join(' ');
  }, [editModalOpen, editColumnIndex, dragColumnIndex, hoverColumnIndex]);

  const canShowColumnDropdown = useCallback((column: ColumnConfig) => (
    !column.isSystem && !isBaseReadOnly() && (canUpdateColumn() || canDeleteColumn())
  ), [isBaseReadOnly, canUpdateColumn, canDeleteColumn]);

  const renderColumnHeader = useCallback((column: ColumnConfig, index: number) => {
    const isColumnDraggable = !column.isSystem && canReorderColumns;
    const columnIdentity = String(column.id || column.key);
    const isPinned = pinnedColumnIds.includes(columnIdentity);
    const isLastPinned = isPinned && lastPinnedColumnId === columnIdentity;
    const isEditing = editModalOpen && editColumnIndex === index;
    const isLocked = column.isSystem || isAutoUuidColumn(column);

    const handleColumnContextMenu = (e: React.MouseEvent) => {
      if (column.isSystem || column.system) {
        return;
      }
      e.preventDefault();
      setOpenColumnDropdownIndex(null);
      handleColContextMenu(e, index);
    };

    const handleDragStart = () => {
      if (isColumnDraggable && index !== undefined) {
        handleColumnDragStart(index);
      }
    };

    const handleDragEnter = () => {
      if (isColumnDraggable && index !== undefined) {
        handleColumnDragEnter(index);
      }
    };

    const handleDragOver = (e: React.DragEvent) => {
      if (isColumnDraggable) {
        e.preventDefault();
      }
    };

    const handleColumnDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
      if (!canShowColumnDropdown(column) || !canUpdateColumn()) {
        return;
      }
      // Ignore double-clicks on the dropdown toggle button itself
      if ((e.target as HTMLElement).closest('button')) {
        return;
      }
      e.preventDefault();
      setOpenColumnDropdownIndex(null);
      handleCloseColMenu();
      // Anchor to the dropdown button so the popup is positioned the same as "Edit" from the menu
      const anchorEl = e.currentTarget.querySelector<HTMLElement>('button[title="Column options"]') ?? e.currentTarget;
      handleEditColumn(column, index, { target: anchorEl });
    };

    const handleDropdownOpenChange = (open: boolean) => {
      if (open) {
        handleCloseColMenu();
      }
      setOpenColumnDropdownIndex(prev => {
        if (open) {
          return index;
        }
        return prev === index ? null : prev;
      });
    };

    return (
      <div //NOSONAR
        key={`${column.id || column.key || 'column'}-${index}`}
        role="columnheader"
        className={getColumnHeaderClassName(column, index)}
        style={{
          width: `${columnWidths[index]}px`,
          minWidth: '80px',
          whiteSpace: 'nowrap',
          height: '35px',
          maxHeight: '35px',
          position: isPinned ? 'sticky' : 'relative',
          left: isPinned ? `${pinnedColumnOffsets[columnIdentity] ?? 48}px` : undefined,
          zIndex: isPinned ? 35 : undefined,
          boxShadow: isLastPinned ? '2px 0 4px -3px rgba(15,23,42,0.14)' : undefined,
        }}
        onContextMenu={handleColumnContextMenu}
        onDoubleClick={handleColumnDoubleClick}
        draggable={isColumnDraggable}
        onDragStart={handleDragStart}
        onDragEnter={handleDragEnter}
        onDragEnd={handleColumnDragEnd}
        onDragOver={handleDragOver}
      >
        <div className={`h-full flex items-center justify-between px-4 relative ${isEditing ? 'overflow-visible' : 'overflow-hidden'}`} style={{ height: '35px' }}>
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            {/* Column type icon */}
            <span className="field-header-icon shrink-0 flex items-center">
              {getFieldTypeIconComponent(
                column.type,
                undefined,
                getRelationTypeFromField(column)
              )}
            </span>
            {/* Column title */}
            <span
              className="text-[12px] cursor-default font-medium text-tertiary truncate block max-w-full"
              style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
            >
              {column.title}
              {isLocked && (
                <Lock className="w-3 h-3 ml-1 inline text-tertiary" />
              )}
            </span>
            {/* Primary key marker */}
            {column.id && primaryKeyColumnIds.includes(String(column.id)) && (() => {
              const label = primaryKeyColumnIds.length > 1
                ? `Primary key field ${primaryKeyColumnIds.indexOf(String(column.id)) + 1} of ${primaryKeyColumnIds.length}`
                : 'Primary key';
              return (
                <span title={label} aria-label={label} role="img" className="shrink-0 inline-flex" data-testid={`primary-key-icon-${column.id}`}>
                  <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                </span>
              );
            })()}
          </div>
          {/* Column dropdown - hide for readonly users */}
          {canShowColumnDropdown(column) && (
            <ColumnDropdown
              onEdit={(anchorEl) => {
                handleEditColumn(column, index, anchorEl ? { target: anchorEl } : undefined);
              }}
              onDelete={() => handleDeleteColumn(column.id!)}
              isOpen={openColumnDropdownIndex === index}
              onOpenChange={handleDropdownOpenChange}
            />
          )}
        </div>
      </div>
    );
  }, [
    canReorderColumns,
    pinnedColumnIds,
    lastPinnedColumnId,
    editModalOpen,
    editColumnIndex,
    columnWidths,
    pinnedColumnOffsets,
    handleColumnDragEnd,
    handleColumnDragEnter,
    handleColumnDragStart,
    handleColContextMenu,
    handleCloseColMenu,
    handleDeleteColumn,
    handleEditColumn,
    openColumnDropdownIndex,
    canShowColumnDropdown,
    canUpdateColumn,
    getColumnHeaderClassName,
    setOpenColumnDropdownIndex,
    primaryKeyColumnIds
  ]);

  const getEstimatedItemCount = useCallback(() => {
    if (!groupedData) {
      return paginatedData.length;
    }
    return groupedData.reduce((sum, group) => {
      const isExpanded = expandedGroups.has(`${group.groupColumn}-${group.groupValue}-0`);
      return sum + 1 + (isExpanded ? group.rows.length : 0);
    }, 0);
  }, [groupedData, expandedGroups, paginatedData.length]);

  const handleVirtualScroll = useCallback((scrollTop: number) => {
    const estimatedItemCount = getEstimatedItemCount();
    const totalContentHeight = estimatedItemCount * 40;
    const scrollThreshold = totalContentHeight - tableBodyHeight - 100;

    if (scrollTop >= scrollThreshold && hasMore) {
      loadNextPage();
    }
  }, [getEstimatedItemCount, hasMore, loadNextPage, tableBodyHeight]);

  return (
    <div ref={tableContainerRef} className="w-full h-[calc(100vh-43px)] bg-background flex flex-col relative" >
      {/* Fixed Header - Toolbar */}
      <div //NOSONAR
        className="sticky top-0 z-30 bg-muted border-b border-border"
        onMouseDown={() => setActiveCell(null)}>
        <div className="flex items-center bg-background gap-2 px-4 py-2">
          {/* Desktop Layout - Hidden on mobile */}
          <div className="hidden md:flex items-center justify-between w-full">
            <div className='flex items-center gap-2'>
              {!isBaseReadOnly() && (
                <FieldsPopover
                  columns={columns as any}
                  fieldConfig={localFieldConfig}
                  onFieldToggle={handleFieldToggle}
                  onEnsureAllFieldsRegistered={handleEnsureAllFieldsRegistered}
                  label="Fields"
                  iconComponent={List}
                />
              )}
              <FilterPopover
                columns={columns}
                filters={viewConfigState.filters}
                onAddFilter={handleAddFilter}
                onRemoveFilter={handleRemoveFilter}
                onUpdateFilter={handleUpdateFilter}
              />
              {!isBaseReadOnly() && (
                <GroupPopover
                  columns={columns}
                  groupBy={viewConfigState.groupBy}
                  setGroupBy={handleGroupByChange}
                />
              )}
              <SortPopover
                columns={columns}
                sorts={viewConfigState.sorts}
                onChange={handleSortChange}
              />
            </div>
           <div className="flex items-center gap-2">
              <GridActionsBar
                isReadOnly={isBaseReadOnly()}
                onActionSelect={handleGridActionSelect}
              />
              <Search
                columns={searchableColumns}
                onSearch={handleSearch}
              />
            </div>
          </div>

          {/* Mobile Layout - Shown on mobile */}
          <div className="flex md:hidden flex-col gap-3 w-full">
            {/* Bottom row: Search */}
            <div className="w-full">
              <Search
                columns={searchableColumns}
                onSearch={handleSearch}
              />
            </div>
          </div>

        </div>
      </div>

      <div className="flex-1 overflow-hidden relative">
        <div //NOSONAR
          ref={tableRef}
          className="h-full overflow-auto"
          data-scroll-container="table"
          onDragOver={(e) => {
            if (dragPinnedStateRef.current !== null) handleDragAutoScroll(e.clientX);
          }}
          onDrop={stopAutoScroll}
          onClick={() => setActiveCell(null)}
        >
          <div className="bg-background w-full">
            {/* Sticky Table Header */}
            <div //NOSONAR
              ref={headerRef}
              className="sticky top-0 z-20 w-full"
              onMouseDown={() => setActiveCell(null)}>
              <div
                className="grid bg-background"
                style={{
                  gridTemplateColumns: `48px ${columnWidths.map(w => w + 'px').join(' ')} 48px`,
                  width: `${totalTableWidth}px`,
                  minWidth: `${totalTableWidth}px`,
                  height: '35px'
                }}
              >
                {/* Row selector header */}
                {(() => {
                  const hideHeaderNumberClass = (canUpdateRecord() && !isBaseReadOnly())
                    ? 'group-hover:hidden'
                    : '';
                  return (
                    <div
                      className="group shrink-0 bg-gray-100 border-r border-b border-secondary flex items-center justify-center"
                      style={{ position: 'sticky', left: 0, zIndex: 25, width: '48px', minWidth: '48px', maxWidth: '48px', height: '35px', boxShadow: 'inset 1px 0 0 var(--color-border-secondary), 2px 0 4px -2px rgba(0,0,0,0.06)' }}
                    >
                      {!isBaseReadOnly() && canUpdateRecord() && (
                        <input
                          type="checkbox"
                          ref={selectAllCheckboxRef}
                          className={`checkbox-primary-brand w-4 h-4 text-primary rounded-xl focus:ring-(--ring-color-primary) ${isAllRowsSelected ? 'grid!' : 'hidden! group-hover:grid!'}`}
                          checked={isAllRowsSelected}
                          onChange={(e) => handleSelectAll(e.target.checked)}
                        />
                      )}
                      <span className={`text-xs font-medium text-tertiary ml-2 inline-block ${(isAllRowsSelected || isSomeRowsSelected) ? 'hidden' : hideHeaderNumberClass}`}>#</span>
                    </div>
                  );
                })()}

                {/* Column headers */}
                {visibleColumns.map((element, index) => renderColumnHeader(element, index))}

                {/* Add column button - only show if user can create columns and not read-only */}
                {canCreateColumn() && !isBaseReadOnly() && (
                  <div className="shrink-0 bg-gray-100 hover:bg-gray-200  flex items-center justify-center h-[35px] border-r border-b relative">
                    <button
                      ref={addColumnButtonRef}
                      className="p-1 rounded bg-transparent hover:bg-transparent transition-colors duration-200 cursor-pointer"
                      title="Add column"
                      onClick={() => setIsColumnModalOpen(prev => !prev)}
                    >
                      <Plus className="w-5 h-5 text-tertiary" />
                    </button>
                    <NewColumnModalPortal
                      ref={newColumnModalRef}
                      isOpen={isColumnModalOpen}
                      onClose={() => setIsColumnModalOpen(false)}
                      onAddColumn={handleAddColumn}
                      fields={columns}
                      isAddNewColumn={true}
                      excludeRefs={[addColumnButtonRef]}
                      addColumnButtonRef={addColumnButtonRef as React.RefObject<HTMLButtonElement>}
                      tableId={tableId}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
            <div ref={tableBodyRef} onKeyDown={handleTableBodyKeyDown}>
              <VirtualizedTableBody
                data={rowsWithDrafts}
                columns={visibleColumns}
                columnWidths={columnWidths}
                pinnedColumnIds={pinnedColumnIds}
                pinnedColumnOffsets={pinnedColumnOffsets}
                selectedRows={selectedRows}
                onRowSelect={handleRowSelect}
                onCellChange={handleGridCellChange}
                cellResets={cellResets}
                invalidCells={invalidCells}
                saveErrorCells={saveErrorCells}
                onExpandRow={canUpdateRecord() && !isBaseReadOnly() ? openEditRecordModal : undefined}
                onContextMenu={handleContextMenu}
                activeCell={activeCell}
                setActiveCell={setActiveCell}
                tableId={tableId}
                height={tableBodyHeight}
                width={totalTableWidth}
                groupedData={groupedDataWithDrafts}
                expandedGroups={expandedGroupsWithDrafts}
                setExpandedGroups={setExpandedGroups}
                visibleColumns={visibleColumns}
                outerRef={tableRef}
                canEdit={canUpdateRecord() && !isBaseReadOnly()}
                canSelectRows={canUpdateRecord() && !isBaseReadOnly()}
                allColumns={columns}
                onScroll={handleVirtualScroll}
              />

              {/* FRONTEND PAGINATION: Add row button with optional loading indicator */}
              {!isBaseReadOnly() && canCreateRecord() && (
                <div className="relative" style={{ height: '40px', width: `${totalTableWidth}px`, minWidth: `${totalTableWidth}px` }}>
                  <div className="shrink-0 w-[48px] h-10 border-r border-b border-secondary flex items-center justify-center bg-gray-100 hover:bg-gray-200" style={{ height: '40px', position: 'sticky', left: 0, zIndex: 2, boxShadow: 'inset 1px 0 0 var(--color-border-secondary), 2px 0 4px -2px rgba(0,0,0,0.06)' }}>
                    <button className="p-1 rounded bg-transparent hover:bg-transparent transition-colors cursor-pointer" title="Add row" onClick={() => { setActiveCell(null); addNewRowAndFocus(); }}>
                      <Plus className="w-5 h-5 text-secondary" />
                    </button>
                  </div>
                </div>
              )}

              {/* Infinite scroll: show loading indicator at the bottom while paging */}
              {isLoadingMore && (
                <div className="w-full flex items-center justify-center py-2 opacity-60">
                  <Loader size={4} />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Fixed Footer */}
      <div className="sticky bottom-0 z-30 bg-card border-t flex items-center px-4 h-12">
        {!isBaseReadOnly() && canCreateRecord() && (
          <NewRowSplitButton
            onAddGridRow={() => { setActiveCell(null); addNewRowAndFocus(); }}
            onAddFormRow={() => { setActiveCell(null); setFormRecordId(null); setIsCreateRecordModalOpen(true); }}
          />
        )}
        <div className="ml-auto flex items-center gap-3 text-sm">
          {/* Virtualization is always enabled - indicator removed to reduce UI clutter */}
          <div className="text-secondary">
            {selectedRows?.size > 0 && (
              <>
                <span>{formatCompactNumber(selectedRows.size)} selected</span>
                <span className="mx-2">•</span>
              </>
            )}
            {hasMore ? (
              <span>
                Showing {formatCompactNumber(paginatedData.length)} of {formatCompactNumber(filteredAndSortedData.length)} rows
              </span>
            ) : (
              <span>{formatCompactNumber(filteredAndSortedData.length)} {filteredAndSortedData.length === 1 ? 'row' : 'rows'}</span>
            )}
          </div>
        </div>
      </div>

      <SplitTableModal
        isOpen={isSplitTableOpen}
        tableData={tableData as any}
        onClose={() => setIsSplitTableOpen(false)}
        onSplit={onRefresh}
        onOpenTable={(newTableId) => {
          const m = tableData?.model as any;
          void navigate(`/workspace/${m?.workspace_id}/base/${m?.base_id}/table/${newTableId}/grid`);
        }}
      />

      <MergeTablesModal
        isOpen={isMergeTablesOpen}
        tableData={tableData as any}
        onClose={() => setIsMergeTablesOpen(false)}
        onMerge={onRefresh}
        onOpenTable={(mergedTableId) => {
          const m = tableData?.model as any;
          void navigate(`/workspace/${m?.workspace_id}/base/${m?.base_id}/table/${mergedTableId}/grid`);
        }}
      />

      <GridDataOperationModal
        isOpen={isGridDataOperationModalOpen}
        action={activeAction}
        columns={visibleColumns}
        tableData={tableData as any}
        onClose={() => {
          closeActionModal();
          resetActionModal();
        }}
      />



      {/* Context menu for row actions - hide for readonly users */}
      {contextMenu.open && contextMenu.rowId !== null && !isBaseReadOnly() && canCreateRecord() && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={handleCloseContextMenu}
          onDelete={() => {
            // If multiple rows are selected, delete all selected rows using bulk delete
            // Otherwise, delete just the right-clicked row
            if (selectedRows.size > 1 && selectedRows.has(contextMenu.rowId!)) {
              void handleBulkDelete();
            } else {
              // Delete just the right-clicked row
              void handleDelete(contextMenu.rowId!);
            }
            handleCloseContextMenu();
          }}
          canDeleteRecord={canDeleteRecord()}
          onEdit={() => openEditRecordModal(contextMenu.rowId!)}
          canEditRecord={selectedRows.size <= 1 && canUpdateRecord()}
          onDuplicate={() => void handleDuplicateRecord(contextMenu.rowId)}
          canDuplicateRecord={selectedRows.size <= 1 && canCreateRecord()}
        />
      )}

      {/* Column context menu - hide for readonly users */}
      {colMenu.open && colMenu.colIndex !== null && !isBaseReadOnly() && (canUpdateColumn() || canDeleteColumn()) && (
        <>
          {/* Overlay to close menu on click outside */}
          <div //NOSONAR
            style={{ position: 'fixed', inset: 0, zIndex: 999 }}
            onMouseDown={handleCloseColMenu}
          />
          <ColumnContextMenu
            x={colMenu.x}
            y={colMenu.y}
            onClose={handleCloseColMenu}
            onEdit={(anchorEl) => {
              handleEditColumn(visibleColumns[colMenu.colIndex!], colMenu.colIndex!, anchorEl ? { target: anchorEl } : undefined);
              handleCloseColMenu();
            }}
            onDelete={() => {
              void handleDeleteColumn(visibleColumns[colMenu.colIndex!].id!);
              handleCloseColMenu();
            }}
            canUpdate={canUpdateColumn()}
            canDelete={canDeleteColumn()}
          />
        </>
      )}

      {/* Edit Column Modal */}
      {editModalOpen && editColumn && editModalPosition && ReactDOM.createPortal(
        <>
          <div //NOSONAR
            ref={backdropRef} className="fixed inset-0 z-50" onMouseDown={() => {
              setEditModalOpen(false);
              setEditColumn(null);
              setEditColumnIndex(null);
            }} />
          <div ref={editModalRef} className="fixed z-50" style={{ top: editModalPosition.top, left: editModalPosition.left }}>
            <Suspense fallback={
              <div className="bg-background border rounded-xl shadow-lg p-8 min-w-[400px]">
                <Loader size={8} />
              </div>
            }>
              <NewColumnModal
                isOpen={editModalOpen}
                onClose={() => { setEditModalOpen(false); setEditColumn(null); setEditColumnIndex(null); }}
                onSave={handleSaveEditColumn}
                initialValues={editColumn}
                fields={columns}
                isAddNewColumn={false}
                isAddNewField={true}
                useBackdrop={false}
                currentTableId={tableId}
              />
            </Suspense>
          </div>
        </>,
        document.body
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmModalOpen && columnToDelete !== null && (
        <DeleteConfirmModal
          isOpen={deleteConfirmModalOpen}
          onClose={() => {
            setDeleteConfirmModalOpen(false);
            setFormulaUsageWarning(null);
          }}
          onConfirm={handleConfirmDeleteColumn}
          message={
            formulaUsageWarning && formulaUsageWarning.length > 0
              ? `Are you sure you want to continue? The "${columns.find(col => col.id === columnToDelete)?.title || 'Unknown Column'}" column is being used in formula field(s): ${formulaUsageWarning.join(', ')}. Removing it could break dependent formulas.`
              : `Are you sure you want to delete the column "${columns.find(col => col.id === columnToDelete)?.title || 'Unknown Column'}"? This action cannot be undone.`
          }
          title="Delete Column"
        />
      )}

      <DeleteConfirmModal
        isOpen={reloadConfirmOpen}
        title="Unsaved changes"
        message="You have unsaved changes on this page. Reloading now will discard them. Do you want to continue?"
        confirmLabel="Reload"
        onClose={() => setReloadConfirmOpen(false)}
        onConfirm={handleConfirmReload}
      />

      {updateFieldConfirmModalOpen &&
        <UpdateFieldConfirmModal
          isOpen={updateFieldConfirmModalOpen}
          title="Field Type Change"
          message='This action cannot be undone. Converting data types may result in data loss; any incompatible filters will be removed. Proceed with caution!'
          onClose={() => {
            setUpdateFieldConfirmModalOpen(false);
            setPendingEditColumnChanges(null);
          }}
          onConfirm={handleConfirmUpdateField}
        />
      }

      {/* Edit Record Modal */}
      <EditRecordModal
        isOpen={isEditRecordModalOpen}
        onClose={closeEditRecordModal}
        onSuccess={() => { try { onRefresh?.(); } catch { } closeEditRecordModal(); }}
        recordId={selectedRecordApiId}
        table={tableData?.model}
        fields={tableData?.columns || []}
        initialValues={buildInitialValuesForEdit({ recordId: selectedRecordId ?? undefined, columns: tableData?.columns || [], rawRecords: tableData?.records || [] })}
        onDelete={async (id: string) => {
          try {
            await handleDelete(id);
          } catch { }
          finally {
            closeEditRecordModal();
          }
        }}
        onDuplicate={() => handleDuplicateRecord(selectedRecordId)}
        title="Edit record"
        submitLabel="Update record"
        onPrevious={showPreviousEditRecord}
        onNext={showNextEditRecord}
        hasPrevious={selectedRecordIndex > 0}
        hasNext={selectedRecordIndex !== -1 && selectedRecordIndex < formRecordIds.length - 1}
      />

      {/* New Row Form Modal */}
      <CreateRecordModal
        isOpen={isCreateRecordModalOpen && formRecordId === null}
        onClose={closeRecordForm}
        onSuccess={() => { try { onRefresh?.(); } catch { } }}
        table={tableData?.model}
        fields={tableData?.columns || []}
        title="New row"
        submitLabel="Save Record"
        layout="record"
        onPrevious={showPreviousFormRecord}
        onNext={showNextFormRecord}
        hasPrevious={formRecordIds.length > 0}
        hasNext={false}
      />

      {/* Existing record reached from the "New row - Form" via Previous / Next */}
      <EditRecordModal
        isOpen={isCreateRecordModalOpen && formRecordId !== null}
        onClose={closeRecordForm}
        onSuccess={() => { try { onRefresh?.(); } catch { } }}
        recordId={formRecordApiId}
        table={tableData?.model}
        fields={tableData?.columns || []}
        initialValues={buildInitialValuesForEdit({ recordId: formRecordId ?? undefined, columns: tableData?.columns || [], rawRecords: tableData?.records || [] })}
        onDelete={async (id: string) => {
          try {
            await handleDelete(id);
          } catch { }
          finally {
            closeRecordForm();
          }
        }}
        onDuplicate={() => handleDuplicateRecord(formRecordId)}
        title="Edit record"
        submitLabel="Update record"
        onPrevious={showPreviousFormRecord}
        onNext={showNextFormRecord}
        hasPrevious={formRecordIndex > 0}
        hasNext={formRecordIndex !== -1}
      />
    </div>

  );
};
