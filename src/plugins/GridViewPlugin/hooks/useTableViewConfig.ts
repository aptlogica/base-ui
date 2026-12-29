// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { isLegacyTitleColumn } from '../../../utils/recordLabel';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useDebounce } from '../../../utils/helpers';
import { parseFieldConfig } from '../../../utils/pluginUtils';
import { filterValidSorts } from '../../../utils/sortUtils';
import { GridColumn as ColumnConfig } from '../types/grid.types';
import { SearchField } from '../../../hooks/useSearch';

export type FilterType = { column: string; operator: string; value: string };
export type GroupByItem = {
  id: string;
  column: string;
  direction: 'asc' | 'desc';
};
export type SortType = { column: string; direction: 'asc' | 'desc' };

export interface ViewConfigState {
  filters: FilterType[];
  groupBy: GroupByItem[];
  sorts: SortType[];
  columnWidths: Record<string, number>;
}

interface UseTableViewConfigOptions {
  baseMeta?: Record<string, any>;
  effectiveViewId?: string;
  columns: ColumnConfig[];
  updateViewMutation?: any;
  searchableColumns: ColumnConfig[];
  isReadOnly?: boolean;
}

export function useTableViewConfig({
  baseMeta,
  effectiveViewId,
  columns,
  updateViewMutation,
  searchableColumns,
  isReadOnly = false,
}: UseTableViewConfigOptions) {
  // View configuration state
  const [viewConfigState, setViewConfigState] = useState<ViewConfigState>({
    filters: [],
    groupBy: [],
    sorts: [],
    columnWidths: {},
  });
  const columnsRef = useRef(columns);
  columnsRef.current = columns;
  // Always holds the latest config so handlers can persist it synchronously
  const viewConfigStateRef = useRef(viewConfigState);
  viewConfigStateRef.current = viewConfigState;

  // Search state
  const defaultSearchField = searchableColumns.length > 0 ? {
    key: searchableColumns[0].key,
    title: searchableColumns[0].title,
    type: searchableColumns[0].type
  } : null;
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSearchField, setSelectedSearchField] = useState<SearchField | null>(defaultSearchField);

  // Real-time filtering while typing
  const [realTimeFilter, setRealTimeFilter] = useState<{ column: string; operator: string; value: string } | null>(null);

  // Local field configuration state
  const [localFieldConfig, setLocalFieldConfig] = useState<any[]>([]);
  const localFieldConfigRef = useRef<any[]>(localFieldConfig);
  localFieldConfigRef.current = localFieldConfig;

  // Helper to parse/normalize viewConfig/meta
  const getConfigObj = useCallback((config: any) => {
    return parseFieldConfig(config);
  }, []);

  // Sync local view state from external view meta when it changes
  // Reset transient filter state on view switch to avoid bleed across views
  useEffect(() => {
    const configObj = getConfigObj(baseMeta);
    // Drop filters left behind by a deleted field (their column no longer exists)
    const knownColumns = new Set<string>();
    columnsRef.current.forEach((c: any) => {
      [c.id, c.key, c.column_name, c.title].forEach(v => { if (v) knownColumns.add(String(v)); });
    });
    const savedFilters = Array.isArray(configObj.filters) ? configObj.filters as FilterType[] : [];
    const validFilters = knownColumns.size === 0
      ? savedFilters
      : savedFilters.filter(f => !f?.column || knownColumns.has(String(f.column)));
    setViewConfigState({
      filters: validFilters,
      groupBy: Array.isArray(configObj.groupBy) ? configObj.groupBy as GroupByItem[] : [],
      sorts: Array.isArray(configObj.sorts) ? configObj.sorts as SortType[] : [],
      columnWidths: configObj.columnWidths || {},
    });
    setRealTimeFilter(null);
  }, [baseMeta, getConfigObj, effectiveViewId]);

  // Guards against server echoes of older saves overwriting newer local toggles
  const hasPendingToggleRef = useRef(false);
  const toggleVersionRef = useRef(0);

  // Initialize local field config from view meta or generate from columns
  useEffect(() => {
    if (hasPendingToggleRef.current) return;
    const existingFieldConfig = Array.isArray(baseMeta?.fieldConfig)
      ? baseMeta.fieldConfig
      : [];

    // Build complete fieldConfig for ALL columns (including system fields)
    const currentFieldConfig: any[] = existingFieldConfig.length > 0
      ? existingFieldConfig.slice()
      : columns
        .filter(c => c.id) // Only include columns with valid IDs
        .map((c, idx) => ({
          id: c.id,
          position: idx,
          // Hide system fields by default, except the Title of an older table
          isHidden: c.isSystem && !isLegacyTitleColumn(c) ? true : !!(c.hidden || c.isHidden)
        }));

    setLocalFieldConfig(prev => (JSON.stringify(prev) === JSON.stringify(currentFieldConfig) ? prev : currentFieldConfig));
  }, [baseMeta?.fieldConfig, columns]);

  // Visible columns based on field config (optimized with Map for O(1) lookups)
  const visibleColumns = useMemo(() => {
    // Create a Map for O(1) field config lookups instead of O(n) find() calls
    const fieldConfigMap = new Map(
      localFieldConfig.map(fc => [String(fc.id), fc])
    );

    // Sort columns by position from fieldConfig, then filter by visibility
    const sortedColumns = [...columns].sort((a, b) => {
      const aConfig = fieldConfigMap.get(String(a.id));
      const bConfig = fieldConfigMap.get(String(b.id));

      const aPosition = aConfig?.position ?? a.position ?? 0;
      const bPosition = bConfig?.position ?? b.position ?? 0;

      return aPosition - bPosition;
    });

    // Filter by visibility using Map lookup
    const currentlyVisibleColumns = sortedColumns.filter(column => {
      if (!column.id) return true; // Show columns without IDs (fallback)

      const fieldConfig = fieldConfigMap.get(String(column.id));
      if (fieldConfig) {
        return !fieldConfig.isHidden; // Show if not hidden
      }

      // If no fieldConfig entry exists, show the column by default
      return true;
    });

    return currentlyVisibleColumns;
  }, [columns, localFieldConfig]);

  // Persist the entire view configuration
  const updateViewConfigBackend = useCallback(async (newConfig: any) => {
    if (effectiveViewId && updateViewMutation) {
      await updateViewMutation.mutateAsync({
        viewId: effectiveViewId,
        view: {
          meta: {
            ...baseMeta,
            ...newConfig
          }
        }
      });
    }
  }, [effectiveViewId, updateViewMutation, baseMeta]);


  // Store current values in refs to avoid recreating debounced function
  const effectiveViewIdRef = useRef(effectiveViewId);
  const baseMetaRef = useRef(baseMeta);

  useEffect(() => {
    effectiveViewIdRef.current = effectiveViewId;
    baseMetaRef.current = baseMeta;
  }, [effectiveViewId, baseMeta]);

  // Debounced API call for field config updates
  const debouncedUpdateFieldConfig = useDebounce(async (fieldConfig: any[], version: number) => {
    try {
      if (effectiveViewIdRef.current && updateViewMutation) {
        await updateViewMutation.mutateAsync({
          viewId: effectiveViewIdRef.current,
          view: {
            meta: {
              ...baseMetaRef.current,
              fieldConfig
            }
          }
        });
      }
    } finally {
      // Only the latest toggle may release the guard; older saves are stale
      if (version === toggleVersionRef.current) {
        hasPendingToggleRef.current = false;
      }
    }
  }, 500);

  // Handle real-time filtering while typing
  const handleRealTimeFilter = useCallback((filter: { column: string; operator: string; value: string; logic?: 'AND' | 'OR' } | null) => {
    setRealTimeFilter(filter);
  }, []);

  // Add a filter and persist view config (only if not read-only)
  const handleAddFilter = useCallback(async (filter: any) => {
    const newFilters = [...viewConfigState.filters, filter];
    const newConfig = { ...viewConfigState, filters: newFilters };
    setViewConfigState(newConfig); // Always update local state
    // Only persist to backend if NOT read-only
    if (!isReadOnly) {
      await updateViewConfigBackend(newConfig);
    }
  }, [viewConfigState, updateViewConfigBackend, isReadOnly]);

  // Remove a filter at given index and persist view config (only if not read-only)
  const handleRemoveFilter = useCallback(async (idx: number) => {
    // Use functional update to avoid stale closure issues
    const prev = viewConfigStateRef.current;
    const newConfig: any = { ...prev, filters: prev.filters.filter((_, i) => i !== idx) };
    viewConfigStateRef.current = newConfig;
    setViewConfigState(newConfig);
    // Clear real-time filter when a saved filter is removed
    setRealTimeFilter(null);
    // Only persist to backend if NOT read-only
    if (!isReadOnly) {
      await updateViewConfigBackend(newConfig);
    }
  }, [updateViewConfigBackend, isReadOnly]);

  // Update a filter at given index and persist view config (only if not read-only)
  const handleUpdateFilter = useCallback(async (idx: number, updates: Partial<any>) => {
    // Use functional update to avoid stale closure issues
    const prev = viewConfigStateRef.current;
    let newConfig: any;
    if (prev.filters[idx]) {
      const newFilters = [...prev.filters];
      newFilters[idx] = { ...newFilters[idx], ...updates };
      newConfig = { ...prev, filters: newFilters };
      viewConfigStateRef.current = newConfig;
      setViewConfigState(newConfig);
    }
    // Only persist to backend if NOT read-only
    if (newConfig && !isReadOnly) {
      await updateViewConfigBackend(newConfig);
    }
  }, [updateViewConfigBackend, isReadOnly]);

  // Expose handleUpdateFilter for use in Table component
  // (This is already returned, but making it explicit)

  // Change groupBy and persist view config (only if not read-only)
  const handleGroupByChange = useCallback(async (newGroupBy: GroupByItem[] | ((prev: GroupByItem[]) => GroupByItem[])) => {
    const resolvedGroupBy = typeof newGroupBy === 'function' ? newGroupBy(viewConfigState.groupBy) : newGroupBy;
    // Filter out empty groups (with empty column) before saving
    const validGroupBy = Array.isArray(resolvedGroupBy) ? resolvedGroupBy.filter(g => g.column?.trim()) : [];
    const newConfig = { ...viewConfigState, groupBy: validGroupBy };
    setViewConfigState(newConfig); // Always update local state
    // Only persist to backend if NOT read-only
    if (!isReadOnly) {
      await updateViewConfigBackend(newConfig);
    }
  }, [viewConfigState, updateViewConfigBackend, isReadOnly]);

  // Change sorts and persist view config (only if not read-only)
  const handleSortChange = useCallback(async (newSorts: any) => {
    // Filter out empty sorts (with empty column) before saving
    const validSorts = filterValidSorts(Array.isArray(newSorts) ? newSorts : []);
    const newConfig = { ...viewConfigState, sorts: validSorts };
    setViewConfigState(newConfig); // Always update local state
    // Only persist to backend if NOT read-only
    if (!isReadOnly) {
      await updateViewConfigBackend(newConfig);
    }
  }, [viewConfigState, updateViewConfigBackend, isReadOnly]);

  // Ensure all fields are registered in fieldConfig when FieldsPopover opens
  const handleEnsureAllFieldsRegistered = useCallback(async () => {
    const existing = Array.isArray(baseMeta?.fieldConfig) ? baseMeta.fieldConfig : [];
    const existingIds = new Set(existing.map((fc: any) => String(fc.id)));

    // Find columns not in fieldConfig
    const missingColumns = columns.filter(c => c.id && !existingIds.has(String(c.id)));

    if (missingColumns.length > 0) {
      // Add missing columns to fieldConfig
      const maxPosition = existing.length > 0 ? Math.max(...existing.map((fc: any) => fc.position || 0)) : -1;
      const newFieldConfig = [
        ...existing,
        ...missingColumns.map((c, idx) => ({
          id: c.id,
          position: maxPosition + 1 + idx,
          // Hide system fields by default, except the Title of an older table
          isHidden: c.isSystem && !isLegacyTitleColumn(c)
        }))
      ];

      // Update local state and persist
      setLocalFieldConfig(newFieldConfig);

      if (effectiveViewId && updateViewMutation) {
        await updateViewMutation.mutateAsync({
          viewId: effectiveViewId,
          view: {
            meta: {
              ...baseMeta,
              fieldConfig: newFieldConfig
            }
          }
        });
      }
    }
  }, [baseMeta, effectiveViewId, columns, updateViewMutation]);

  // Toggle field visibility in this view and persist to view meta
  const handleFieldToggle = useCallback((fieldId: string) => {
    hasPendingToggleRef.current = true;
    const version = ++toggleVersionRef.current;
    // Keep the latest config in a ref so the update is computed once (not inside a state updater)
    const updatedFieldConfig = localFieldConfigRef.current.map((fc: any) =>
      String(fc.id) === String(fieldId) ? { ...fc, isHidden: !fc.isHidden } : fc
    );
    localFieldConfigRef.current = updatedFieldConfig;
    setLocalFieldConfig(updatedFieldConfig);

    // Debounced API call - will only execute after 500ms of no more toggles
    void debouncedUpdateFieldConfig(updatedFieldConfig, version);
  }, [debouncedUpdateFieldConfig]);

  // Reorder fields (visibility+position) from FieldsPopover and persist
  const handleFieldOrderChange = useCallback(async (newColumns: ColumnConfig[]) => {
    // Create a map of new positions from reordered columns
    const newColumnMap = new Map<string, number>();
    newColumns.forEach((col, index) => {
      if (col.id) {
        newColumnMap.set(String(col.id), index);
      }
    });

    // Update fieldConfig preserving all columns, updating positions for reordered ones
    const updatedFieldConfig = localFieldConfig.map((fc: any) => {
      const newPosition = newColumnMap.get(String(fc.id));
      if (newPosition !== undefined) {
        // This column was reordered, use new position
        return { ...fc, position: newPosition };
      }
      // This column wasn't in the reordered list (hidden), keep existing position but adjust
      return fc;
    });

    // Also handle any new columns that might not be in fieldConfig yet
    const existingIds = new Set(localFieldConfig.map((fc: any) => String(fc.id)));
    newColumns.forEach((col, index) => {
      if (col.id && !existingIds.has(String(col.id))) {
        updatedFieldConfig.push({
          id: col.id,
          position: index,
          isHidden: !!(col.hidden || col.isHidden)
        });
      }
    });

    // Sort by position and re-index to ensure no gaps
    updatedFieldConfig.sort((a: any, b: any) => (a.position || 0) - (b.position || 0));
    const finalFieldConfig = updatedFieldConfig.map((fc: any, idx: number) => ({
      ...fc,
      position: idx
    }));

    // Update local state immediately for optimistic UI
    setLocalFieldConfig(finalFieldConfig);

    // Persist to backend
    if (effectiveViewId && updateViewMutation) {
      try {
        await updateViewMutation.mutateAsync({
          viewId: effectiveViewId,
          view: {
            meta: {
              ...baseMeta,
              fieldConfig: finalFieldConfig
            }
          }
        });
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error('Failed to save field order:', errorMessage);
      }
    }
  }, [localFieldConfig, baseMeta, effectiveViewId, updateViewMutation]);

  return {
    viewConfigState,
    setViewConfigState,
    searchTerm,
    setSearchTerm,
    selectedSearchField,
    setSelectedSearchField,
    realTimeFilter,
    localFieldConfig,
    setLocalFieldConfig,
    visibleColumns,
    handleRealTimeFilter,
    handleAddFilter,
    handleRemoveFilter,
    handleUpdateFilter,
    handleGroupByChange,
    handleSortChange,
    handleEnsureAllFieldsRegistered,
    handleFieldToggle,
    handleFieldOrderChange,
    updateViewConfigBackend,
  };
}
