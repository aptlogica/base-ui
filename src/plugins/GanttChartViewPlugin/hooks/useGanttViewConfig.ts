// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { isLegacyTitleColumn } from '../../../utils/recordLabel';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useDebounce } from '../../../utils/helpers';
import { SortItem, compareValues } from '../../../utils/sortUtils';
import { extractFieldConfigFromMeta, generateDefaultFieldConfig, mergeFieldConfigWithColumns } from '../../../utils/viewFieldConfigUtils';
import { applyFilters } from '../../../utils/filterUtils';
import { isFormulaField } from '../../../utils/fieldUtils';
import { GanttTask } from './useGanttData';
import { buildPositionSignature, buildReorderedFieldConfig } from '../../../utils/viewConfigShared';
import { useLinkFilterLabels } from '../../../hooks/useLinkFilterLabels';
import { useViewFilterSortHandlers, type ViewFilterType } from '../../../hooks/useViewFilterSortHandlers';
import { getRowKey } from '../../../utils/rowIdentity';

export type FilterType = ViewFilterType;

interface UseGanttViewConfigOptions {
  view?: any;
  columns: any[];
  /** Every column of the table, for the filter (the chart itself hides some, such as lookups) */
  filterColumns?: any[];
  updateView?: any;
  tasks?: GanttTask[];
  isReadOnly?: boolean;
}

export function useGanttViewConfig({
  view,
  columns,
  filterColumns,
  updateView,
  tasks = [],
  isReadOnly = false,
}: UseGanttViewConfigOptions) {
  // Filters state
  const [filters, setFilters] = useState<FilterType[]>([]);
  
  // Real-time draft filter (for preview before saving)
  const [draftFilter, setDraftFilter] = useState<FilterType | null>(null);
  
  // Sorts state
  const [sorts, setSorts] = useState<SortItem[]>([]);
  
  // Local field configuration state
  const [localFieldConfig, setLocalFieldConfig] = useState<Array<{
    id: string;
    position: number;
    isHidden: boolean;
  }>>([]);
  
  // Track if we've initialized to prevent resetting user changes
  const initializedRef = useRef(false);
  const lastBackendConfigRef = useRef<string>('');

  // Initialize filters and sorts from view meta
  useEffect(() => {
    if (view?.meta) {
      setFilters(view.meta.filters || []);
      setSorts(view.meta.sorts || []);
    }
  }, [view?.id, view?.meta?.filters, view?.meta?.sorts]);

  // Initialize local field config from view meta or generate from columns
  useEffect(() => {
    if (!columns.length) return;

    const existingFieldConfig = extractFieldConfigFromMeta(view?.meta);
    const backendConfigStr = buildPositionSignature(existingFieldConfig);

    // If we haven't initialized yet, initialize from backend or generate default
    if (!initializedRef.current) {
      if (existingFieldConfig.length > 0) {
        // Use backend config if it exists, but ensure all columns are included
        const completeConfig = mergeFieldConfigWithColumns(existingFieldConfig, columns);
        
        setLocalFieldConfig(completeConfig);
        lastBackendConfigRef.current = buildPositionSignature(completeConfig);
        initializedRef.current = true;
      } else {
        // Generate default config (first 3-4 fields visible by default)
        const defaultFieldConfig = generateDefaultFieldConfig(
          columns,
          4,
          (col) => {
            // Exclude attachment fields, formula fields, and system fields (except the Title of an older table)
            const isAttachmentField = col.type === 'attachment' || col.uidt === 'attachment';
            const isFormulaFieldType = isFormulaField(col);
            const isSystemField = col.system && !isLegacyTitleColumn(col);
            return isAttachmentField || isFormulaFieldType || isSystemField;
          }
        );

        const defaultConfigStr = buildPositionSignature(defaultFieldConfig);
        setLocalFieldConfig(defaultFieldConfig);
        lastBackendConfigRef.current = defaultConfigStr;
        initializedRef.current = true;
      }
      return;
    }

    // After initialization, only update if backend config actually changed
    if (initializedRef.current && backendConfigStr !== lastBackendConfigRef.current && existingFieldConfig.length > 0) {
      const mergedConfig = mergeFieldConfigWithColumns(existingFieldConfig, columns);
      
      setLocalFieldConfig(mergedConfig);
      lastBackendConfigRef.current = buildPositionSignature(mergedConfig);
    } else if (initializedRef.current && existingFieldConfig.length === 0 && localFieldConfig.length > 0) {
      // No backend config but we have local config - check for new columns
      const mergedConfig = mergeFieldConfigWithColumns(localFieldConfig, columns);
      
      if (mergedConfig.length !== localFieldConfig.length) {
        setLocalFieldConfig(mergedConfig);
      }
    }
  }, [view?.meta, columns]);

  // Store current values in refs to avoid recreating debounced function
  const updateViewRef = useRef(updateView);
  const viewRef = useRef(view);
  
  useEffect(() => {
    updateViewRef.current = updateView;
    viewRef.current = view;
  }, [updateView, view]);

  // Debounced API call for field config updates
  const debouncedUpdateFieldConfig = useDebounce(async (fieldConfig: any[]) => {
    if (updateViewRef.current && viewRef.current?.id) {
      try {
        await updateViewRef.current(viewRef.current.id, {
          meta: {
            ...viewRef.current.meta,
            fieldConfig
          }
        });
        lastBackendConfigRef.current = buildPositionSignature(fieldConfig);
      } catch (error) {
        console.error('Failed to save field config:', error);
      }
    }
  }, 500);

  // Visible columns based on field config (optimized with Map for O(1) lookups)
  const visibleColumns = useMemo(() => {
    if (!Array.isArray(localFieldConfig) || localFieldConfig.length === 0) return columns;

    // Create a Map for O(1) field config lookups instead of O(n) find() calls
    const fieldConfigMap = new Map(
      localFieldConfig.map(fc => [String(fc.id), fc])
    );

    return columns
      .map(col => {
        const fieldConfig = fieldConfigMap.get(String(col.id));
        if (fieldConfig) {
          return {
            ...col,
            hidden: Boolean(fieldConfig.isHidden),
            is_hidden: Boolean(fieldConfig.isHidden),
            position: fieldConfig.position ?? col.position
          };
        }
        return col;
      })
      .filter(col => !col.hidden && !col.is_hidden)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  }, [columns, localFieldConfig]);

  const {
    handleRealTimeFilter,
    handleAddFilter,
    handleRemoveFilter,
    handleUpdateFilter,
    handleSortChange,
  } = useViewFilterSortHandlers<SortItem>({
    filters,
    setFilters,
    setDraftFilter,
    isReadOnly,
    persistFilters: async (next) => {
      if (!updateView || !view?.id) return;
      await updateView(view.id, { meta: { ...view.meta, filters: next } });
    },
    persistSorts: async (next) => {
      if (!updateView || !view?.id) return;
      await updateView(view.id, { meta: { ...view.meta, sorts: next } });
    },
  });

  const handleSortChangeWithState = useCallback(async (newSorts: SortItem[]) => {
    setSorts(newSorts);
    await handleSortChange(newSorts);
  }, [handleSortChange]);

  // Handle field toggle with debounced persistence
  const handleFieldToggle = useCallback((fieldId: string) => {
    if (!updateView) return;

    setLocalFieldConfig(prevConfig => {
      const updatedFieldConfig = prevConfig.map((fc: any) => {
        if (String(fc.id) === String(fieldId)) {
          return { ...fc, isHidden: !fc.isHidden };
        }
        return fc;
      });

      void debouncedUpdateFieldConfig(updatedFieldConfig);

      return updatedFieldConfig;
    });
  }, [updateView, debouncedUpdateFieldConfig]);

  // Handle field order change (optimized with Map to avoid multiple find() calls)
  const handleFieldOrderChange = useCallback(async (newColumns: any[]) => {
    if (!updateView || !view?.id) return;

    const existingFieldConfig = (view?.meta?.fieldConfig || []) as any[];
    const finalFieldConfig = buildReorderedFieldConfig(existingFieldConfig, newColumns);

    setLocalFieldConfig(finalFieldConfig as any[]);

    await updateView(view.id, {
      meta: {
        ...view.meta,
        fieldConfig: finalFieldConfig
      }
    });
  }, [updateView, view]);

  // the text of the linked rows, for the filters that use a link field
  const linkFilterLabels = useLinkFilterLabels(
    filterColumns ?? columns,
    draftFilter ? [...filters, draftFilter] : filters
  );

  // Apply filters to tasks
  // Includes both saved filters and draft/real-time filter for preview
  const filteredTasks = useMemo(() => {
    const hasFilters = Array.isArray(filters) && filters.length > 0;
    const hasDraftFilter = draftFilter !== null;
    
    if (!hasFilters && !hasDraftFilter) return tasks;
    
    // Combine saved filters with draft filter (if any) for real-time preview
    const allFilters = hasDraftFilter 
      ? [...filters, draftFilter]
      : filters;
    
    // Convert tasks to records format for filtering
    const records = tasks.map(task => ({
      data: task.rawData,
      id: task.id
    }));
    
    // Map columns to the format expected by applyFilters (with key property)
    const columnsForFiltering = (filterColumns ?? columns).map(col => ({
      key: col.column_name,  // Use column_name as the key
      column_name: col.column_name,
      title: col.title,
      type: col.uidt,
      uidt: col.uidt,
      id: col.id,
      config: col.meta
    }));
    
    // Apply filters using the standard filter utility (includes both saved and draft)
    const filteredRecords = applyFilters(records, allFilters, columnsForFiltering, linkFilterLabels);
    
    // Create a Set for O(1) lookups instead of O(n) some() calls
    const filteredRecordIds = new Set(
      filteredRecords.map(record => getRowKey(record))
    );
    
    // Convert back to tasks using Set lookup
    const filtered = tasks.filter(task => 
      filteredRecordIds.has(String(task.id))
    );
    
    return filtered;
  }, [tasks, filters, draftFilter, columns, filterColumns, linkFilterLabels]);

  // Create sorted tasks list for sidebar only (don't affect the chart)
  const sortedTasksForSidebar = useMemo(() => {
    if (!sorts || sorts.length === 0) return filteredTasks;
    
    // Create a map for O(1) column lookups
    const columnMap = new Map(columns.map(col => [col.column_name, col]));
    
    const sorted = [...filteredTasks].sort((a, b) => {
      for (const sort of sorts) {
        if (!sort.column) continue;
        
        const column = columnMap.get(sort.column);
        if (!column) continue;
        
        const aValue = a.rawData?.[sort.column];
        const bValue = b.rawData?.[sort.column];
        
        const comparison = compareValues(aValue, bValue, column.uidt || 'string');
        if (comparison !== 0) {
          return sort.direction === 'asc' ? comparison : -comparison;
        }
      }
      return 0;
    });
    
    return sorted;
  }, [filteredTasks, sorts, columns]);

  return {
    // State
    filters,
    sorts,
    localFieldConfig,
    visibleColumns,
    filteredTasks,
    sortedTasksForSidebar,
    
    // Handlers
    handleRealTimeFilter,
    handleAddFilter,
    handleRemoveFilter,
    handleUpdateFilter,
    handleSortChange: handleSortChangeWithState,
    handleFieldToggle,
    handleFieldOrderChange,
  };
}

