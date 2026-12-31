import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, createEvent, waitFor, act } from '@testing-library/react';
import { ToastProvider } from '../../../../../components/common/Toast';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { applyFilters, getDisplayDecimals } from '../../../../../utils/filterUtils';
import { sortRowsByDataKey } from '../../../../../utils/sortUtils';
let Table: typeof import('../Table').Table;
import { clearDraftCache } from '../../../hooks/useDraftRows';
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();
const mockCellEditClick = vi.fn();

const mockUseAllViews = vi.fn();
const mockUsePrimaryKey = vi.fn();
const mockUpsertRow = vi.fn();
const mockDuplicateRow = vi.fn();
const mockUseTableConstraints = vi.fn();
const mockHandleCellChange = vi.fn();
const mockUseTableViewConfig = vi.fn();
const mockUseFrontendPagination = vi.fn();
const mockUseCellEditing = vi.fn();
const mockUseColumnManagement = vi.fn();
const mockUseTableModals = vi.fn();
const mockUseBaseAccess = vi.fn();
const mockUseGridDataOperationModal = vi.fn();

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));

vi.mock('../../../../../hooks/useApi', () => ({
  useAllViews: mockUseAllViews,
  queryKeys: { tables: (baseId: string) => ['bases', baseId, 'tables'] },
  usePrimaryKey: (...args: unknown[]) => mockUsePrimaryKey(...args),
  useUpsertRow: () => ({ mutateAsync: mockUpsertRow }),
  useDuplicateRow: () => ({ mutateAsync: mockDuplicateRow }),
  useTableConstraints: (...args: unknown[]) => mockUseTableConstraints(...args),
  useGetTenantUsers: () => ({ data: undefined }),
  useGetTable: () => ({ data: undefined }),
  useCaseNormalize: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), mutate: vi.fn(), isLoading: false }),
  useExtractSubstring: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), mutate: vi.fn(), isLoading: false }),
  useFindReplace: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), mutate: vi.fn(), isLoading: false }),
  useMergeColumns: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), mutate: vi.fn(), isLoading: false }),
  useRemoveDuplicates: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), mutate: vi.fn(), isLoading: false }),
  useRemoveSpecialCharacters: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), mutate: vi.fn(), isLoading: false }),
  useRemoveFormatting: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), mutate: vi.fn(), isLoading: false }),
  useTrimWhitespace: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), mutate: vi.fn(), isLoading: false }),
  useSplitColumn: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), mutate: vi.fn(), isLoading: false }),
}));

vi.mock('../../../hooks/useTableViewConfig', () => ({
  useTableViewConfig: mockUseTableViewConfig,
}));

vi.mock('../../../../../hooks/useFrontendPagination', () => ({
  useFrontendPagination: mockUseFrontendPagination,
}));

vi.mock('../../../hooks/useCellEditing', () => ({
  useCellEditing: mockUseCellEditing,
}));

vi.mock('../../../hooks/useColumnManagement', () => ({
  useColumnManagement: mockUseColumnManagement,
}));

vi.mock('../../../hooks/useTableModals', () => ({
  useTableModals: mockUseTableModals,
}));

vi.mock('../../../../../hooks/useBaseAccess', () => ({
  useBaseAccess: mockUseBaseAccess,
}));

vi.mock('../../../../../utils/filterUtils', () => ({
  applyFilters: vi.fn((rows: any[]) => rows),
  getDisplayDecimals: vi.fn(() => null),
}));

vi.mock('../../../../../utils/sortUtils', () => ({
  sortRowsByDataKey: vi.fn((_: any, __: any, rows: any[]) => rows),
}));

vi.mock('../../../../../components/shared/table/FilterPopover', () => ({
  FilterPopover: ({ onUpdateFilter }: any) => (
    <div data-testid="filter-popover">
      <button type="button" onClick={() => onUpdateFilter?.(0, { value: 'updated' })}>
        Update Filter
      </button>
    </div>
  ),
}));

vi.mock('../../../../../components/shared/table/FieldsPopover', () => ({
  FieldsPopover: () => <div data-testid="fields-popover" />,
}));

vi.mock('../../../../../components/shared/table/GroupPopover', () => ({
  GroupPopover: () => <div data-testid="group-popover" />,
}));

vi.mock('../../../../../components/shared/table/SortPopover', () => ({
  SortPopover: () => <div data-testid="sort-popover" />,
}));

vi.mock('../../../../../components/shared/table/Search', () => ({
  Search: ({ onSearch }: any) => (
    <button type="button" onClick={() => onSearch?.('Row', { key: 'name' })}>
      Search
    </button>
  ),
}));

vi.mock('../components/ContextMenu', () => ({
  ContextMenu: ({ onDelete, onEdit, onDuplicate, onClose, canDuplicateRecord }: any) => (
    <div data-testid="context-menu" data-can-duplicate={String(canDuplicateRecord)}>
      <button type="button" onClick={() => onDuplicate?.()}>
        Context Duplicate
      </button>
      <button type="button" onClick={() => onDelete?.()}>
        Context Delete
      </button>
      <button type="button" onClick={() => onEdit?.()}>
        Context Edit
      </button>
      <button type="button" onClick={() => onClose?.()}>
        Context Close
      </button>
    </div>
  ),
}));

vi.mock('../components/ColumnContextMenu', () => ({
  ColumnContextMenu: ({ onEdit, onDelete, onClose }: any) => (
    <div data-testid="column-context-menu">
      <button type="button" onClick={() => onEdit?.(document.body)}>
        Col Menu Edit
      </button>
      <button type="button" onClick={() => onDelete?.()}>
        Col Menu Delete
      </button>
      <button type="button" onClick={() => onClose?.()}>
        Col Menu Close
      </button>
    </div>
  ),
}));

vi.mock('../../toolbar/GridActionsBar', () => ({
  GridActionsBar: ({ onActionSelect }: any) => (
    <button type="button" onClick={() => onActionSelect?.({ id: 'find_replace', label: 'Find' })}>
      Open Grid Action
    </button>
  ),
}));

vi.mock('../../../hooks/useGridDataOperationModal', () => ({
  useGridDataOperationModal: () => mockUseGridDataOperationModal(),
}));

vi.mock('../../modal/GridDataOperationModal', () => ({
  GridDataOperationModal: ({ isOpen, onClose }: any) =>
    isOpen ? (
      <div data-testid="grid-data-op-modal">
        <button type="button" onClick={() => onClose?.()}>
          Close Grid Op
        </button>
      </div>
    ) : null,
}));

vi.mock('../components/VirtualizedTableBody', () => ({
  VirtualizedTableBody: ({
    data,
    groupedData,
    onRowSelect,
    onContextMenu,
    onScroll,
    setActiveCell,
    setExpandedGroups,
    onCellChange,
    invalidCells,
  }: any) => (
    <div data-testid="virtualized-body">
      <div data-testid="row-count">{data?.length ?? 0}</div>
      <div data-testid="last-row">{JSON.stringify(data?.[data.length - 1] ?? {})}</div>
      <div data-testid="invalid-cells">{JSON.stringify(invalidCells ?? {})}</div>
      <button type="button" onClick={() => onCellChange?.(data?.[data.length - 1]?.id, 'name', 'HR')}>
        Fill Last Name
      </button>
      <button type="button" onClick={() => onCellChange?.('1', 'name', '')}>
        Clear First Name
      </button>
      <button type="button" onClick={() => onCellChange?.('2', 'name', 'Row 1')}>
        Copy First Name To Second
      </button>
      {(data ?? []).map((row: any) => {
        const rowId = String(row?._meta?.id || row?.id || '');
        return (
          <div key={rowId} data-row-id={rowId}>
            <div data-col-key="name">
              <span role="button" tabIndex={0} aria-label={`edit-name-${rowId}`} onClick={() => mockCellEditClick(rowId, 'name')} onKeyDown={() => {}} />
              <input type="text" aria-label={`input-name-${rowId}`} />
              <input type="color" aria-label={`color-name-${rowId}`} />
            </div>
            <div data-col-key="value" tabIndex={-1} aria-label={`cell-value-${rowId}`} />
          </div>
        );
      })}
      <div data-testid="grouped-flag">{groupedData ? 'yes' : 'no'}</div>
      <button type="button" onClick={() => onRowSelect?.('1', true)}>
        Select First Row
      </button>
      <button type="button" onClick={() => onRowSelect?.('1', false)}>
        Deselect First Row
      </button>
      <button type="button" onClick={() => onRowSelect?.('2', true)}>
        Select Second Row
      </button>
      <button type="button" onClick={(e) => onContextMenu?.(e as any, '1')}>
        Open Context
      </button>
      <button type="button" onClick={() => onScroll?.(0)}>
        Trigger Scroll
      </button>
      <button type="button" onClick={() => onScroll?.(999999)}>
        Trigger Scroll Far
      </button>
      <button type="button" onClick={() => setActiveCell?.({ rowId: '1', colKey: 'name' })}>
        Set Active Cell
      </button>
      <button
        type="button"
        onClick={() => setExpandedGroups?.(new Set(['name-Row 1-0', 'name-(Empty)-0']))}
      >
        Expand Groups
      </button>
    </div>
  ),
}));

vi.mock('../components/ColumnDropdown', () => ({
  ColumnDropdown: ({ onEdit, onDelete, onOpenChange }: any) => (
    <div data-testid="column-dropdown">
      <button type="button" onClick={() => onOpenChange?.(true)}>
        Open Dropdown
      </button>
      <button type="button" onClick={() => onOpenChange?.(false)}>
        Close Dropdown
      </button>
      <button type="button" onClick={() => onEdit?.(document.body)}>
        Edit Column
      </button>
      <button type="button" onClick={() => onEdit?.(undefined)}>
        Edit Column No Anchor
      </button>
      <button type="button" onClick={() => onDelete?.()}>
        Delete Column
      </button>
    </div>
  ),
}));

vi.mock('../modals/NewColumnModalPortal', () => ({
  NewColumnModalPortal: React.forwardRef(({ isOpen, onClose }: any, ref: any) =>
    isOpen ? (
      <div data-testid="new-column-modal-portal" ref={ref}>
        <button type="button" onClick={() => onClose?.()}>
          Close New Column Portal
        </button>
      </div>
    ) : null
  ),
}));

vi.mock('../../../../../components/modals/DeleteConfirmModal', () => ({
  __esModule: true,
  default: ({ isOpen, onClose, onConfirm, message }: any) =>
    isOpen ? (
      <div data-testid="delete-confirm-modal">
        <span data-testid="delete-confirm-message">{message}</span>
        <button type="button" onClick={() => onClose?.()}>
          Close Delete Confirm
        </button>
        <button type="button" onClick={() => onConfirm?.()}>
          Confirm Delete Column
        </button>
      </div>
    ) : null,
}));

vi.mock('../../../../../components/modals/EditRecordModal', () => ({
  __esModule: true,
  default: ({ isOpen, onClose, onSuccess, onDelete, onDuplicate, onPrevious, onNext, hasPrevious, hasNext, recordId }: any) =>
    isOpen ? (
      <div
        data-testid="edit-record-modal"
        data-record-id={recordId}
        data-has-previous={String(Boolean(hasPrevious))}
        data-has-next={String(Boolean(hasNext))}
      >
        <button type="button" onClick={() => onDuplicate?.()}>
          Duplicate From Edit Record
        </button>
        <button type="button" onClick={() => onPrevious?.()}>
          Previous Edit Record
        </button>
        <button type="button" onClick={() => onNext?.()}>
          Next Edit Record
        </button>
        <button type="button" onClick={() => onClose?.()}>
          Close Edit Record
        </button>
        <button type="button" onClick={() => onSuccess?.()}>
          Success Edit Record
        </button>
        <button type="button" onClick={() => onDelete?.('1')}>
          Delete From Edit Record
        </button>
        <button type="button" onClick={() => onDelete?.('invalid-id')}>
          Delete Invalid From Edit
        </button>
      </div>
    ) : null,
}));

vi.mock('../../../../../components/modals/CreateRecordModal', () => ({
  __esModule: true,
  default: ({ isOpen, onClose, onSuccess, onPrevious, onNext, hasPrevious, title }: any) =>
    isOpen ? (
      <div data-testid="create-record-modal" data-has-previous={String(Boolean(hasPrevious))}>
        <span>{title}</span>
        <button type="button" onClick={() => onSuccess?.()}>
          Success Create Record
        </button>
        <button type="button" onClick={() => onPrevious?.()}>
          Previous Create Record
        </button>
        <button type="button" onClick={() => onNext?.()}>
          Next Create Record
        </button>
        <button type="button" onClick={() => onClose?.()}>
          Close Create Record
        </button>
      </div>
    ) : null,
}));

vi.mock('../../../../../components/modals/UpdateFieldConfirmModal', () => ({
  __esModule: true,
  default: ({ isOpen, onClose, onConfirm }: any) =>
    isOpen ? (
      <div data-testid="update-field-confirm-modal">
        <button type="button" onClick={() => onClose?.()}>
          Close Update Field Confirm
        </button>
        <button type="button" onClick={() => onConfirm?.()}>
          Confirm Update Field
        </button>
      </div>
    ) : null,
}));

vi.mock('../../../../../components/modals/NewColumnModal', () => ({
  __esModule: true,
  NewColumnModal: ({ onClose }: any) => (
    <div data-testid="new-column-modal">
      <button type="button" onClick={() => onClose?.()}>
        Close New Column Modal
      </button>
    </div>
  ),
}));

vi.mock('../../../../../utils/initialValues', () => ({
  buildInitialValuesForEdit: vi.fn(() => ({ name: 'Row 1' })),
}));

vi.mock('../../../../../components/ui/Loader', () => ({
  Loader: () => <div data-testid="loader" />,
}));

vi.mock('../../../../../components/common/Toast', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../../components/common/Toast')>();
  return {
    ...actual,
    useToast: () => ({
      success: mockToastSuccess,
      error: mockToastError,
      info: vi.fn(),
      warning: vi.fn(),
    }),
  };
});

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return {
    ...actual,
    // Keep portals in the test document so callbacks remain reachable
    createPortal: (node: React.ReactNode, container?: Element | DocumentFragment) =>
      actual.createPortal(node, container ?? document.body),
  };
});

const tableData = {
  model: { id: 'tbl-1', base_id: 'base-1' },
  columns: [
    { id: 'col-1', title: 'Name', column_name: 'name', uidt: 'text', order_index: 0 },
    { id: 'col-2', title: 'Value', column_name: 'value', uidt: 'number', order_index: 1 },
  ],
  records: [
    { id: '1', name: 'Row 1', value: 10, created_at: '2026-01-01', updated_at: '2026-01-02' },
  ],
  views: [{ id: 'view-1', type: 'grid', meta: {} }],
};

const setupDefaultMocks = () => {
  mockUseAllViews.mockReturnValue({ data: [] });
  mockUsePrimaryKey.mockReturnValue({ data: undefined });
  mockUseTableConstraints.mockReturnValue({ data: undefined });
  mockDuplicateRow.mockReset();
  mockUseBaseAccess.mockReturnValue({
    isBaseReadOnly: () => false,
    canCreateColumn: () => true,
    canDeleteRecord: () => true,
    canUpdateRecord: () => true,
    canCreateRecord: () => true,
    canUpdateColumn: () => true,
    canDeleteColumn: () => true,
  });

  mockUseTableViewConfig.mockReturnValue({
    viewConfigState: { filters: [], sorts: [], groupBy: [], columnWidths: {} },
    setViewConfigState: vi.fn(),
    searchTerm: '',
    setSearchTerm: vi.fn(),
    selectedSearchField: null,
    setSelectedSearchField: vi.fn(),
    realTimeFilter: null,
    localFieldConfig: {},
    visibleColumns: [
      { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
      { id: 'col-2', key: 'value', column_name: 'value', title: 'Value', type: 'number', isSystem: false, system: false },
    ],
    handleAddFilter: vi.fn(),
    handleRemoveFilter: vi.fn(),
    handleUpdateFilter: vi.fn(),
    handleGroupByChange: vi.fn(),
    handleSortChange: vi.fn(),
    handleEnsureAllFieldsRegistered: vi.fn(),
    handleFieldToggle: vi.fn(),
    handleFieldOrderChange: vi.fn(),
    updateViewConfigBackend: vi.fn(),
  });

  mockUseFrontendPagination.mockReturnValue({
    allLoadedData: [
      { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
    ],
    loadNextPage: vi.fn(),
    hasMore: false,
    isLoadingMore: false,
  });

  mockUseCellEditing.mockReturnValue({ handleCellChange: mockHandleCellChange });

  mockUseColumnManagement.mockReturnValue({
    isColumnModalOpen: false,
    setIsColumnModalOpen: vi.fn(),
    editColumn: null,
    editColumnIndex: null,
    editModalOpen: false,
    setEditModalOpen: vi.fn(),
    editModalPosition: null,
    deleteConfirmModalOpen: false,
    setDeleteConfirmModalOpen: vi.fn(),
    columnToDelete: null,
    updateFieldConfirmModalOpen: false,
    setUpdateFieldConfirmModalOpen: vi.fn(),
    setPendingEditColumnChanges: vi.fn(),
    dragColumnIndex: null,
    hoverColumnIndex: null,
    handleAddColumn: vi.fn(),
    handleEditColumn: vi.fn(),
    handleSaveEditColumn: vi.fn(),
    handleConfirmUpdateField: vi.fn(),
    handleDeleteColumn: vi.fn(),
    handleConfirmDeleteColumn: vi.fn(),
    handleColumnDragStart: vi.fn(),
    handleColumnDragEnter: vi.fn(),
    handleColumnDragEnd: vi.fn(),
    setEditColumn: vi.fn(),
    setEditColumnIndex: vi.fn(),
    formulaUsageWarning: null,
    setFormulaUsageWarning: vi.fn(),
  });

  mockUseTableModals.mockReturnValue({
    contextMenu: { open: false, rowId: null, x: 0, y: 0 },
    handleContextMenu: vi.fn(),
    handleCloseContextMenu: vi.fn(),
    colMenu: { open: false, colIndex: null, x: 0, y: 0 },
    handleColContextMenu: vi.fn(),
    handleCloseColMenu: vi.fn(),
  });

  mockUseGridDataOperationModal.mockReturnValue({
    activeAction: null,
    isOpen: false,
    openActionModal: vi.fn(),
    closeActionModal: vi.fn(),
    resetActionModal: vi.fn(),
  });
};

const renderWithToast = (ui: React.ReactElement) => {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>
  );
};

describe('Table', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockToastError.mockClear();
    mockToastSuccess.mockClear();
    setupDefaultMocks();
    (globalThis as any).ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
  });

  beforeEach(async () => {
    if (!Table) {
      ({ Table } = await import('../Table'));
    }
  }, 30000);

  it('titles a rejected cell save that repeats a unique key, and shows the server message', () => {
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    const { onSaveError } = mockUseCellEditing.mock.calls.at(-1)![0];

    act(() => {
      onSaveError({
        rowId: '1',
        columnKey: 'name',
        error: Object.assign(new Error('A record with Customer Id = abc already exists'), { code: 'TCN_1012' }),
      });
    });

    expect(mockToastError).toHaveBeenCalledWith(
      'A record with Customer Id = abc already exists',
      expect.objectContaining({ title: 'Duplicate value not allowed' })
    );
  });

  it('uses a general heading for other rejected cell saves', () => {
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    const { onSaveError } = mockUseCellEditing.mock.calls.at(-1)![0];

    act(() => {
      onSaveError({ rowId: '1', columnKey: 'name', error: new Error('Something went wrong') });
    });

    expect(mockToastError).toHaveBeenCalledWith('Something went wrong', expect.objectContaining({ title: 'Not saved' }));
  });

  it('renders add row button and selection checkbox when editable', () => {
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getAllByRole('button', { name: /add row/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('checkbox')).toBeInTheDocument();
  });

  it('marks primary key columns with a key icon', () => {
    mockUsePrimaryKey.mockReturnValue({ data: { column_ids: ['col-1'] } });
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(mockUsePrimaryKey).toHaveBeenCalledWith('tbl-1');
    expect(screen.getByTestId('primary-key-icon-col-1')).toHaveAttribute('title', 'Primary key');
    expect(screen.queryByTestId('primary-key-icon-col-2')).not.toBeInTheDocument();
  });

  it('numbers the fields of a composite primary key', () => {
    mockUsePrimaryKey.mockReturnValue({ data: { column_ids: ['col-2', 'col-1'] } });
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('primary-key-icon-col-2')).toHaveAttribute('title', 'Primary key field 1 of 2');
    expect(screen.getByTestId('primary-key-icon-col-1')).toHaveAttribute('title', 'Primary key field 2 of 2');
  });

  it('hides add row button when read-only', () => {
    mockUseBaseAccess.mockReturnValue({
      isBaseReadOnly: () => true,
      canCreateColumn: () => false,
      canDeleteRecord: () => false,
      canUpdateRecord: () => false,
      canCreateRecord: () => false,
      canUpdateColumn: () => false,
      canDeleteColumn: () => false,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /add row/i })).not.toBeInTheDocument();
  });

  it('hides add row button when create record permission is false', () => {
    mockUseBaseAccess.mockReturnValue({
      isBaseReadOnly: () => false,
      canCreateColumn: () => true,
      canDeleteRecord: () => true,
      canUpdateRecord: () => true,
      canCreateRecord: () => false,
      canUpdateColumn: () => true,
      canDeleteColumn: () => true,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /add row/i })).not.toBeInTheDocument();
  });

  it('renders context menu when open and allowed', () => {
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: '1', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('context-menu')).toBeInTheDocument();
  });

  it('shows selected count after selecting a row', () => {
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /^select first row$/i }));
    expect(screen.getByText(/selected/)).toBeInTheDocument();
  });

  it('shows paging text when hasMore is true', () => {
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
      ],
      loadNextPage: vi.fn(),
      hasMore: true,
      isLoadingMore: false,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByText(/showing/i)).toBeInTheDocument();
  });

  it('filters rows by search term and triggers filters/sorts', () => {
    mockUseFrontendPagination.mockImplementation(({ data }: any) => ({
      allLoadedData: data,
      loadNextPage: vi.fn(),
      hasMore: false,
      isLoadingMore: false,
    }));
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [{ field: 'name', op: 'is', value: 'Row 1' }], sorts: [{ key: 'name', direction: 'asc' }], groupBy: [], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: 'missing',
      setSearchTerm: vi.fn(),
      selectedSearchField: { key: 'name' },
      setSelectedSearchField: vi.fn(),
      realTimeFilter: { field: 'name', op: 'is', value: 'Row 1' },
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
        { id: 'col-2', key: 'value', column_name: 'value', title: 'Value', type: 'number', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('row-count')).toHaveTextContent('0');
    expect(applyFilters).toHaveBeenCalled();
    expect(sortRowsByDataKey).toHaveBeenCalled();
  });

  it('selects all visible rows via the header checkbox', () => {
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    expect(screen.getByText(/selected/)).toBeInTheDocument();
  });

  it('builds grouped data when groupBy is configured', () => {
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [], sorts: [], groupBy: [{ column: 'name', direction: 'asc' }], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('grouped-flag')).toHaveTextContent('yes');
  });

  it('does not open row context menu when read-only', () => {
    const handleContextMenu = vi.fn();
    mockUseBaseAccess.mockReturnValue({
      isBaseReadOnly: () => true,
      canCreateColumn: () => false,
      canDeleteRecord: () => false,
      canUpdateRecord: () => false,
      canCreateRecord: () => false,
      canUpdateColumn: () => false,
      canDeleteColumn: () => false,
    });
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: false, rowId: null, x: 0, y: 0 },
      handleContextMenu,
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /open context/i }));
    expect(handleContextMenu).not.toHaveBeenCalled();
  });

  it('hides column dropdown for system columns', () => {
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [], sorts: [], groupBy: [], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: true, system: true },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.queryByTestId('column-dropdown')).not.toBeInTheDocument();
  });

  it('hides column dropdown when read-only or no column permissions', () => {
    mockUseBaseAccess.mockReturnValue({
      isBaseReadOnly: () => true,
      canCreateColumn: () => false,
      canDeleteRecord: () => false,
      canUpdateRecord: () => false,
      canCreateRecord: () => false,
      canUpdateColumn: () => false,
      canDeleteColumn: () => false,
    });

    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [], sorts: [], groupBy: [], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.queryByTestId('column-dropdown')).not.toBeInTheDocument();
  });

  it('renders new column highlight when column is marked as new', () => {
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [], sorts: [], groupBy: [], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false, isNew: true },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    const header = screen.getByRole('columnheader');
    expect(header.className).toContain('ring-2');
    expect(header.className).toContain('bg-yellow-50');
  });

  it('sets header checkbox indeterminate when some rows are selected', () => {
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
        { id: '2', _meta: { id: '2' }, data: { name: 'Row 2', value: 20 } },
      ],
      loadNextPage: vi.fn(),
      hasMore: false,
      isLoadingMore: false,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /^select first row$/i }));

    const headerCheckbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(headerCheckbox.indeterminate).toBe(true);
  });

  it('shows column dropdown when delete permission is allowed', () => {
    mockUseBaseAccess.mockReturnValue({
      isBaseReadOnly: () => false,
      canCreateColumn: () => false,
      canDeleteRecord: () => false,
      canUpdateRecord: () => false,
      canCreateRecord: () => false,
      canUpdateColumn: () => false,
      canDeleteColumn: () => true,
    });

    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [], sorts: [], groupBy: [], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('column-dropdown')).toBeInTheDocument();
  });

  it('shows singular row count when only one row and no paging', () => {
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
      ],
      loadNextPage: vi.fn(),
      hasMore: false,
      isLoadingMore: false,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByText(/1 row/i)).toBeInTheDocument();
  });

  it('toggles add column modal when clicking add column button', () => {
    const setIsColumnModalOpen = vi.fn();
    mockUseColumnManagement.mockReturnValue({
      isColumnModalOpen: false,
      setIsColumnModalOpen,
      editColumn: null,
      editColumnIndex: null,
      editModalOpen: false,
      setEditModalOpen: vi.fn(),
      editModalPosition: null,
      deleteConfirmModalOpen: false,
      setDeleteConfirmModalOpen: vi.fn(),
      columnToDelete: null,
      updateFieldConfirmModalOpen: false,
      setUpdateFieldConfirmModalOpen: vi.fn(),
      setPendingEditColumnChanges: vi.fn(),
      dragColumnIndex: null,
      hoverColumnIndex: null,
      handleAddColumn: vi.fn(),
      handleEditColumn: vi.fn(),
      handleSaveEditColumn: vi.fn(),
      handleConfirmUpdateField: vi.fn(),
      handleDeleteColumn: vi.fn(),
      handleConfirmDeleteColumn: vi.fn(),
      handleColumnDragStart: vi.fn(),
      handleColumnDragEnter: vi.fn(),
      handleColumnDragEnd: vi.fn(),
      setEditColumn: vi.fn(),
      setEditColumnIndex: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByTitle('Add column'));
    expect(setIsColumnModalOpen).toHaveBeenCalledTimes(1);
  });

  it('invokes column dropdown edit/delete handlers', () => {
    const handleEditColumn = vi.fn();
    const handleDeleteColumn = vi.fn();
    mockUseColumnManagement.mockReturnValue({
      isColumnModalOpen: false,
      setIsColumnModalOpen: vi.fn(),
      editColumn: null,
      editColumnIndex: null,
      editModalOpen: false,
      setEditModalOpen: vi.fn(),
      editModalPosition: null,
      deleteConfirmModalOpen: false,
      setDeleteConfirmModalOpen: vi.fn(),
      columnToDelete: null,
      updateFieldConfirmModalOpen: false,
      setUpdateFieldConfirmModalOpen: vi.fn(),
      setPendingEditColumnChanges: vi.fn(),
      dragColumnIndex: null,
      hoverColumnIndex: null,
      handleAddColumn: vi.fn(),
      handleEditColumn,
      handleSaveEditColumn: vi.fn(),
      handleConfirmUpdateField: vi.fn(),
      handleDeleteColumn,
      handleConfirmDeleteColumn: vi.fn(),
      handleColumnDragStart: vi.fn(),
      handleColumnDragEnter: vi.fn(),
      handleColumnDragEnd: vi.fn(),
      setEditColumn: vi.fn(),
      setEditColumnIndex: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getAllByRole('button', { name: /edit column/i })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: /delete column/i })[0]);

    expect(handleEditColumn).toHaveBeenCalled();
    expect(handleDeleteColumn).toHaveBeenCalled();
  });

  it('wires column drag events to handlers', () => {
    const handleColumnDragStart = vi.fn();
    const handleColumnDragEnter = vi.fn();
    const handleColumnDragEnd = vi.fn();
    mockUseColumnManagement.mockReturnValue({
      isColumnModalOpen: false,
      setIsColumnModalOpen: vi.fn(),
      editColumn: null,
      editColumnIndex: null,
      editModalOpen: false,
      setEditModalOpen: vi.fn(),
      editModalPosition: null,
      deleteConfirmModalOpen: false,
      setDeleteConfirmModalOpen: vi.fn(),
      columnToDelete: null,
      updateFieldConfirmModalOpen: false,
      setUpdateFieldConfirmModalOpen: vi.fn(),
      setPendingEditColumnChanges: vi.fn(),
      dragColumnIndex: null,
      hoverColumnIndex: null,
      handleAddColumn: vi.fn(),
      handleEditColumn: vi.fn(),
      handleSaveEditColumn: vi.fn(),
      handleConfirmUpdateField: vi.fn(),
      handleDeleteColumn: vi.fn(),
      handleConfirmDeleteColumn: vi.fn(),
      handleColumnDragStart,
      handleColumnDragEnter,
      handleColumnDragEnd,
      setEditColumn: vi.fn(),
      setEditColumnIndex: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    const headers = screen.getAllByRole('columnheader');
    fireEvent.dragStart(headers[0]);
    fireEvent.dragEnter(headers[0]);
    fireEvent.dragEnd(headers[0]);

    expect(handleColumnDragStart).toHaveBeenCalled();
    expect(handleColumnDragEnter).toHaveBeenCalled();
    expect(handleColumnDragEnd).toHaveBeenCalled();
  });

  it('opens column context menu on header right-click', () => {
    const handleColContextMenu = vi.fn();
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: false, rowId: null, x: 0, y: 0 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu,
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    const headers = screen.getAllByRole('columnheader');
    fireEvent.contextMenu(headers[0]);
    expect(handleColContextMenu).toHaveBeenCalledTimes(1);
  });

  it('renders delete and update confirmation modals when open', () => {
    mockUseColumnManagement.mockReturnValue({
      isColumnModalOpen: false,
      setIsColumnModalOpen: vi.fn(),
      editColumn: null,
      editColumnIndex: null,
      editModalOpen: false,
      setEditModalOpen: vi.fn(),
      editModalPosition: null,
      deleteConfirmModalOpen: true,
      setDeleteConfirmModalOpen: vi.fn(),
      columnToDelete: 'col-1',
      updateFieldConfirmModalOpen: true,
      setUpdateFieldConfirmModalOpen: vi.fn(),
      setPendingEditColumnChanges: vi.fn(),
      dragColumnIndex: null,
      hoverColumnIndex: null,
      handleAddColumn: vi.fn(),
      handleEditColumn: vi.fn(),
      handleSaveEditColumn: vi.fn(),
      handleConfirmUpdateField: vi.fn(),
      handleDeleteColumn: vi.fn(),
      handleConfirmDeleteColumn: vi.fn(),
      handleColumnDragStart: vi.fn(),
      handleColumnDragEnter: vi.fn(),
      handleColumnDragEnd: vi.fn(),
      setEditColumn: vi.fn(),
      setEditColumnIndex: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('delete-confirm-modal')).toBeInTheDocument();
    expect(screen.getByTestId('update-field-confirm-modal')).toBeInTheDocument();
  });

  it('renders edit column modal when open', async () => {
    mockUseColumnManagement.mockReturnValue({
      isColumnModalOpen: false,
      setIsColumnModalOpen: vi.fn(),
      editColumn: { id: 'col-1', key: 'name', title: 'Name', type: 'text' },
      editColumnIndex: 0,
      editModalOpen: true,
      setEditModalOpen: vi.fn(),
      editModalPosition: { top: 10, left: 10 },
      deleteConfirmModalOpen: false,
      setDeleteConfirmModalOpen: vi.fn(),
      columnToDelete: null,
      updateFieldConfirmModalOpen: false,
      setUpdateFieldConfirmModalOpen: vi.fn(),
      setPendingEditColumnChanges: vi.fn(),
      dragColumnIndex: null,
      hoverColumnIndex: null,
      handleAddColumn: vi.fn(),
      handleEditColumn: vi.fn(),
      handleSaveEditColumn: vi.fn(),
      handleConfirmUpdateField: vi.fn(),
      handleDeleteColumn: vi.fn(),
      handleConfirmDeleteColumn: vi.fn(),
      handleColumnDragStart: vi.fn(),
      handleColumnDragEnter: vi.fn(),
      handleColumnDragEnd: vi.fn(),
      setEditColumn: vi.fn(),
      setEditColumnIndex: vi.fn(),
      formulaUsageWarning: null,
      setFormulaUsageWarning: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(
      (await screen.findByTestId('new-column-modal')) || screen.getByTestId('loader')
    ).toBeTruthy();
  });

  it('loads next page on scroll when more data is available', () => {
    const loadNextPage = vi.fn();
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
      ],
      loadNextPage,
      hasMore: true,
      isLoadingMore: false,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /^trigger scroll$/i }));
    expect(loadNextPage).toHaveBeenCalledTimes(1);
  });

  it('adds a row via mutation when clicking add row', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);

    renderWithToast(
      <Table
        tableData={tableData as any}
        onRefresh={vi.fn()}
        actions={{ addRow: { mutateAsync } } as any}
      />
    );

    const addButtons = screen.getAllByRole('button', { name: /add row/i });
    fireEvent.click(addButtons[0]);

    expect(mutateAsync).toHaveBeenCalledWith({ model_id: 'tbl-1' });
  });

  describe('new row split button', () => {
    beforeEach(() => localStorage.clear());

    it('adds a row in the grid by default', () => {
      const mutateAsync = vi.fn().mockResolvedValue(undefined);
      renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} actions={{ addRow: { mutateAsync } } as any} />);

      fireEvent.click(screen.getByRole('button', { name: 'New row - Grid' }));

      expect(mutateAsync).toHaveBeenCalledWith({ model_id: 'tbl-1' });
      expect(screen.queryByTestId('create-record-modal')).not.toBeInTheDocument();
    });

    it('opens the record form when New row - Form is chosen and keeps it as the default', () => {
      const mutateAsync = vi.fn().mockResolvedValue(undefined);
      renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} actions={{ addRow: { mutateAsync } } as any} />);

      fireEvent.click(screen.getByRole('button', { name: /choose how to add a new row/i }));
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'New row - Form' }));

      expect(screen.getByTestId('create-record-modal')).toHaveTextContent('New row');
      expect(mutateAsync).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Close Create Record' }));
      expect(screen.queryByTestId('create-record-modal')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'New row - Form' }));
      expect(screen.getByTestId('create-record-modal')).toBeInTheDocument();
    });
  });

  describe('custom primary key', () => {
    beforeEach(() => {
      clearDraftCache();
      // Key: Name (col-1)
      mockUsePrimaryKey.mockReturnValue({ data: { column_ids: ['col-1'] } });
    });

    it('adds a draft row in the grid instead of creating a record', () => {
      const mutateAsync = vi.fn();
      renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} actions={{ addRow: { mutateAsync } } as any} />);
      const before = Number(screen.getByTestId('row-count').textContent);

      fireEvent.click(screen.getAllByRole('button', { name: /add row/i })[0]);

      expect(mutateAsync).not.toHaveBeenCalled();
      expect(Number(screen.getByTestId('row-count').textContent)).toBe(before + 1);
      // The empty key cell of the draft is shown in red
      expect(screen.getByTestId('invalid-cells').textContent).toContain('"name":"Required: part of the primary key"');
    });

    it('inserts the draft once its key cells are filled in', async () => {
      vi.useFakeTimers();
      try {
      mockUpsertRow.mockResolvedValue({ data: { record: { id: 7 } } });
      const onRefresh = vi.fn();
      renderWithToast(<Table tableData={tableData as any} onRefresh={onRefresh} actions={{ addRow: { mutateAsync: vi.fn() } } as any} />);

      fireEvent.click(screen.getAllByRole('button', { name: /add row/i })[0]);
      fireEvent.click(screen.getByRole('button', { name: 'Fill Last Name' }));
      expect(screen.getByTestId('invalid-cells').textContent).toBe('{}');
      await act(async () => { vi.advanceTimersByTime(600); });

      expect(mockUpsertRow).toHaveBeenCalledWith({ model_id: 'tbl-1', values: { 'col-1': 'HR' } });
      expect(onRefresh).toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('does not send a key value that repeats another row', () => {
      const twoRows = { ...tableData, records: [...tableData.records, { id: '2', name: 'Row 2', value: 20 }] };
      renderWithToast(<Table tableData={twoRows as any} onRefresh={vi.fn()} />);

      fireEvent.click(screen.getByRole('button', { name: 'Copy First Name To Second' }));

      expect(mockHandleCellChange).not.toHaveBeenCalled();
      expect(mockToastError).toHaveBeenCalledWith('Name = "Row 1" is already used by record #1.', expect.anything());
    });

    it('does not send an emptied key cell of a saved row', () => {
      renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

      fireEvent.click(screen.getByRole('button', { name: 'Clear First Name' }));

      expect(mockHandleCellChange).not.toHaveBeenCalled();
    });
  });

  it('invokes search handler to update search state', () => {
    const setSearchTerm = vi.fn();
    const setSelectedSearchField = vi.fn();
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [], sorts: [], groupBy: [], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm,
      selectedSearchField: null,
      setSelectedSearchField,
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
        { id: 'col-2', key: 'value', column_name: 'value', title: 'Value', type: 'number', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getAllByRole('button', { name: /search/i })[0]);
    expect(setSearchTerm).toHaveBeenCalledWith('Row');
    expect(setSelectedSearchField).toHaveBeenCalledWith({ key: 'name' });
  });

  it('shows error toast when add row mutation fails', async () => {
    const mutateAsync = vi.fn().mockRejectedValue(new Error('fail'));

    renderWithToast(
      <Table
        tableData={tableData as any}
        onRefresh={vi.fn()}
        actions={{ addRow: { mutateAsync } } as any}
      />
    );

    fireEvent.click(screen.getAllByRole('button', { name: /add row/i })[0]);
    await waitFor(() => expect(mockToastError).toHaveBeenCalled());
  });

  it('renders delete confirm modal when column delete is pending', () => {
    mockUseColumnManagement.mockReturnValue({
      isColumnModalOpen: false,
      setIsColumnModalOpen: vi.fn(),
      editColumn: null,
      editColumnIndex: null,
      editModalOpen: false,
      setEditModalOpen: vi.fn(),
      editModalPosition: null,
      deleteConfirmModalOpen: true,
      setDeleteConfirmModalOpen: vi.fn(),
      columnToDelete: 'col-1',
      updateFieldConfirmModalOpen: false,
      setUpdateFieldConfirmModalOpen: vi.fn(),
      setPendingEditColumnChanges: vi.fn(),
      dragColumnIndex: null,
      hoverColumnIndex: null,
      handleAddColumn: vi.fn(),
      handleEditColumn: vi.fn(),
      handleSaveEditColumn: vi.fn(),
      handleConfirmUpdateField: vi.fn(),
      handleDeleteColumn: vi.fn(),
      handleConfirmDeleteColumn: vi.fn(),
      handleColumnDragStart: vi.fn(),
      handleColumnDragEnter: vi.fn(),
      handleColumnDragEnd: vi.fn(),
      setEditColumn: vi.fn(),
      setEditColumnIndex: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('delete-confirm-modal')).toBeInTheDocument();
  });

  it('renders update field confirm modal when flag is set', () => {
    mockUseColumnManagement.mockReturnValue({
      isColumnModalOpen: false,
      setIsColumnModalOpen: vi.fn(),
      editColumn: null,
      editColumnIndex: null,
      editModalOpen: false,
      setEditModalOpen: vi.fn(),
      editModalPosition: null,
      deleteConfirmModalOpen: false,
      setDeleteConfirmModalOpen: vi.fn(),
      columnToDelete: null,
      updateFieldConfirmModalOpen: true,
      setUpdateFieldConfirmModalOpen: vi.fn(),
      setPendingEditColumnChanges: vi.fn(),
      dragColumnIndex: null,
      hoverColumnIndex: null,
      handleAddColumn: vi.fn(),
      handleEditColumn: vi.fn(),
      handleSaveEditColumn: vi.fn(),
      handleConfirmUpdateField: vi.fn(),
      handleDeleteColumn: vi.fn(),
      handleConfirmDeleteColumn: vi.fn(),
      handleColumnDragStart: vi.fn(),
      handleColumnDragEnter: vi.fn(),
      handleColumnDragEnd: vi.fn(),
      setEditColumn: vi.fn(),
      setEditColumnIndex: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('update-field-confirm-modal')).toBeInTheDocument();
  });

  it('renders column context menu overlay when colMenu is open', () => {
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: false, rowId: null, x: 0, y: 0 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: true, colIndex: 0, x: 10, y: 10 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('column-context-menu')).toBeInTheDocument();
  });

  it('closes column context menu when overlay is clicked', () => {
    const handleCloseColMenu = vi.fn();
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: false, rowId: null, x: 0, y: 0 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: true, colIndex: 0, x: 10, y: 10 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu,
    });

    const { container } = renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    const overlay = container.querySelector('div[style*="position: fixed"]');
    expect(overlay).toBeInTheDocument();
    fireEvent.mouseDown(overlay as HTMLElement);
    expect(handleCloseColMenu).toHaveBeenCalled();
  });

  it('shows loader at bottom when loading more', () => {
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
      ],
      loadNextPage: vi.fn(),
      hasMore: true,
      isLoadingMore: true,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    expect(screen.getByTestId('loader')).toBeInTheDocument();
  });

  const columnMgmt = (overrides: Record<string, unknown> = {}) => ({
    isColumnModalOpen: false,
    setIsColumnModalOpen: vi.fn(),
    editColumn: null,
    editColumnIndex: null,
    editModalOpen: false,
    setEditModalOpen: vi.fn(),
    editModalPosition: null,
    deleteConfirmModalOpen: false,
    setDeleteConfirmModalOpen: vi.fn(),
    columnToDelete: null,
    updateFieldConfirmModalOpen: false,
    setUpdateFieldConfirmModalOpen: vi.fn(),
    setPendingEditColumnChanges: vi.fn(),
    dragColumnIndex: null,
    hoverColumnIndex: null,
    handleAddColumn: vi.fn(),
    handleEditColumn: vi.fn(),
    handleSaveEditColumn: vi.fn(),
    handleConfirmUpdateField: vi.fn(),
    handleDeleteColumn: vi.fn(),
    handleConfirmDeleteColumn: vi.fn(),
    handleColumnDragStart: vi.fn(),
    handleColumnDragEnter: vi.fn(),
    handleColumnDragEnd: vi.fn(),
    setEditColumn: vi.fn(),
    setEditColumnIndex: vi.fn(),
    formulaUsageWarning: null,
    setFormulaUsageWarning: vi.fn(),
    ...overrides,
  });

  it('resolves view by viewId when provided', () => {
    const data = {
      ...tableData,
      views: [
        { id: 'view-1', type: 'grid', meta: { a: 1 } },
        { id: 'view-2', type: 'grid', meta: { b: 2 } },
      ],
    };
    renderWithToast(<Table tableData={data as any} viewId="view-2" onRefresh={vi.fn()} />);
    expect(screen.getByTestId('virtualized-body')).toBeInTheDocument();
  });

  it('falls back when viewId is not found and when tableData is missing', () => {
    renderWithToast(<Table tableData={tableData as any} viewId="missing" onRefresh={vi.fn()} />);
    expect(screen.getByTestId('virtualized-body')).toBeInTheDocument();

    renderWithToast(<Table onRefresh={vi.fn()} />);
    expect(screen.getAllByTestId('virtualized-body').length).toBeGreaterThan(0);
  });

  it('uses tableData.view when views array is absent', () => {
    const data = {
      model: { id: 'tbl-1', base_id: 'base-1' },
      columns: tableData.columns,
      records: tableData.records,
      view: { id: 'direct-view', type: 'grid', meta: {} },
    };
    renderWithToast(<Table tableData={data as any} onRefresh={vi.fn()} />);
    expect(screen.getByTestId('virtualized-body')).toBeInTheDocument();
  });

  it('invokes filter update handler from FilterPopover', () => {
    const handleUpdateFilter = vi.fn();
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [{ field: 'name', op: 'is', value: 'x' }], sorts: [], groupBy: [], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter,
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /update filter/i }));
    expect(handleUpdateFilter).toHaveBeenCalledWith(0, { value: 'updated' });
  });

  it('opens row context menu when editable and allowed', () => {
    const handleContextMenu = vi.fn();
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: false, rowId: null, x: 0, y: 0 },
      handleContextMenu,
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /open context/i }));
    expect(handleContextMenu).toHaveBeenCalled();
  });

  it('deselects a row and clears select-all checkbox', () => {
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
        { id: '2', _meta: { id: '2' }, data: { name: 'Row 2', value: 20 } },
      ],
      loadNextPage: vi.fn(),
      hasMore: false,
      isLoadingMore: false,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(screen.getByText(/selected/)).toBeInTheDocument();

    fireEvent.click(checkbox);
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^select first row$/i }));
    expect(screen.getByText(/selected/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /deselect first row/i }));
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
  });

  it('deletes a single row from context menu', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    const onRefresh = vi.fn();
    const handleCloseContextMenu = vi.fn();
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: '1', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu,
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(
      <Table
        tableData={tableData as any}
        onRefresh={onRefresh}
        actions={{ deleteRecord: { mutateAsync } } as any}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /context delete/i }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ model_id: 'tbl-1', row_id: 1 }));
    expect(mockToastSuccess).toHaveBeenCalled();
    expect(onRefresh).toHaveBeenCalled();
    expect(handleCloseContextMenu).toHaveBeenCalled();
  });

  it('shows error toast when delete has invalid row id', async () => {
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: 'not-a-number', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(
      <Table
        tableData={tableData as any}
        onRefresh={vi.fn()}
        actions={{ deleteRecord: { mutateAsync: vi.fn() } } as any}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /context delete/i }));
    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith(
        'Unable to delete record: invalid row id',
        expect.any(Object)
      )
    );
  });

  it('shows the reason in a toast, not an alert, when delete fails', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    mockToastError.mockClear();
    const mutateAsync = vi.fn().mockRejectedValue(new Error('boom'));
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: '1', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(
      <Table
        tableData={tableData as any}
        onRefresh={vi.fn()}
        actions={{ deleteRecord: { mutateAsync } } as any}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /context delete/i }));
    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith('boom', expect.objectContaining({ title: 'Failed to delete record' }))
    );
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it('bulk deletes when multiple selected rows include context row', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    const onRefresh = vi.fn(() => {
      throw new Error('refresh failed');
    });
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
        { id: '2', _meta: { id: '2' }, data: { name: 'Row 2', value: 20 } },
      ],
      loadNextPage: vi.fn(),
      hasMore: false,
      isLoadingMore: false,
    });
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: '1', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(
      <Table
        tableData={
          {
            ...tableData,
            records: [
              { id: '1', name: 'Row 1', value: 10, created_at: '2026-01-01', updated_at: '2026-01-02' },
              { id: '2', name: 'Row 2', value: 20, created_at: '2026-01-01', updated_at: '2026-01-02' },
            ],
          } as any
        }
        onRefresh={onRefresh}
        actions={{ bulkDeleteRecords: { mutateAsync } } as any}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /^select first row$/i }));
    fireEvent.click(screen.getByRole('button', { name: /select second row/i }));
    fireEvent.click(screen.getByRole('button', { name: /context delete/i }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ model_id: 'tbl-1', row_ids: [1, 2] })
    );
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  describe('bulk delete toast', () => {
    const twoRows = [
      { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
      { id: '2', _meta: { id: '2' }, data: { name: 'Row 2', value: 20 } },
    ];

    const bulkDeleteAndGetToast = async (response: unknown) => {
      const mutateAsync = vi.fn().mockResolvedValue(response);
      mockToastSuccess.mockClear();
      mockUseFrontendPagination.mockReturnValue({
        allLoadedData: twoRows,
        loadNextPage: vi.fn(),
        hasMore: false,
        isLoadingMore: false,
      });
      mockUseTableModals.mockReturnValue({
        contextMenu: { open: true, rowId: '1', x: 10, y: 10 },
        handleContextMenu: vi.fn(),
        handleCloseContextMenu: vi.fn(),
        colMenu: { open: false, colIndex: null, x: 0, y: 0 },
        handleColContextMenu: vi.fn(),
        handleCloseColMenu: vi.fn(),
      });

      renderWithToast(
        <Table
          tableData={
            {
              ...tableData,
              records: [
                { id: '1', name: 'Row 1', value: 10, created_at: '2026-01-01', updated_at: '2026-01-02' },
                { id: '2', name: 'Row 2', value: 20, created_at: '2026-01-01', updated_at: '2026-01-02' },
              ],
            } as any
          }
          onRefresh={vi.fn()}
          actions={{ bulkDeleteRecords: { mutateAsync } } as any}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /^select first row$/i }));
      fireEvent.click(screen.getByRole('button', { name: /select second row/i }));
      fireEvent.click(screen.getByRole('button', { name: /context delete/i }));

      await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled());
      return mockToastSuccess.mock.calls[0][0];
    };

    it('reports the count the server deleted, not the number of ids sent', async () => {
      const message = await bulkDeleteAndGetToast({ success: true, data: { deleted_count: 1 } });
      expect(message).toBe('1 row deleted');
    });

    it('reports the server count when it is more than one', async () => {
      const message = await bulkDeleteAndGetToast({ data: { deleted_count: 2 } });
      expect(message).toBe('2 rows deleted');
    });

    it('falls back to the number of ids sent when the response has no count', async () => {
      const message = await bulkDeleteAndGetToast(undefined);
      expect(message).toBe('2 rows deleted');
    });
  });

  it('shows error when bulk delete finds no valid numeric ids', async () => {
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: 'abc', _meta: { id: 'abc' }, data: { name: 'Row A', value: 1 } },
        { id: 'def', _meta: { id: 'def' }, data: { name: 'Row B', value: 2 } },
      ],
      loadNextPage: vi.fn(),
      hasMore: false,
      isLoadingMore: false,
    });
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: 'abc', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(
      <Table
        tableData={
          {
            ...tableData,
            records: [
              { id: 'abc', name: 'Row A', value: 1, created_at: '', updated_at: '' },
              { id: 'def', name: 'Row B', value: 2, created_at: '', updated_at: '' },
            ],
          } as any
        }
        onRefresh={vi.fn()}
        actions={{ bulkDeleteRecords: { mutateAsync: vi.fn() } } as any}
      />
    );

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /context delete/i }));

    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith(
        'No valid rows selected for deletion',
        expect.any(Object)
      )
    );
  });

  it('shows error toast when bulk delete mutation fails', async () => {
    const mutateAsync = vi.fn().mockRejectedValue(new Error('bulk fail'));
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
        { id: '2', _meta: { id: '2' }, data: { name: 'Row 2', value: 20 } },
      ],
      loadNextPage: vi.fn(),
      hasMore: false,
      isLoadingMore: false,
    });
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: '1', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(
      <Table
        tableData={
          {
            ...tableData,
            records: [
              { id: '1', name: 'Row 1', value: 10, created_at: '', updated_at: '' },
              { id: '2', name: 'Row 2', value: 20, created_at: '', updated_at: '' },
            ],
          } as any
        }
        onRefresh={vi.fn()}
        actions={{ bulkDeleteRecords: { mutateAsync } } as any}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /^select first row$/i }));
    fireEvent.click(screen.getByRole('button', { name: /select second row/i }));
    fireEvent.click(screen.getByRole('button', { name: /context delete/i }));

    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith(
        'Failed to delete records. Please try again.',
        expect.any(Object)
      )
    );
  });

  it('opens edit record modal from context menu and handles success refresh errors', async () => {
    const onRefresh = vi.fn(() => {
      throw new Error('refresh boom');
    });
    const handleCloseContextMenu = vi.fn();
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: '1', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu,
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(
      <Table tableData={tableData as any} onRefresh={onRefresh} />
    );

    fireEvent.click(screen.getByRole('button', { name: /context edit/i }));
    expect(handleCloseContextMenu).toHaveBeenCalled();
    expect(screen.getByTestId('edit-record-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /success edit record/i }));
    expect(screen.queryByTestId('edit-record-modal')).not.toBeInTheDocument();
  });

  it('closes edit record modal via close button', () => {
    const handleCloseContextMenu = vi.fn();
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: '1', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu,
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /context edit/i }));
    fireEvent.click(screen.getByRole('button', { name: /close edit record/i }));
    expect(screen.queryByTestId('edit-record-modal')).not.toBeInTheDocument();
  });

  it('deletes from edit record modal and closes', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId: '1', x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });

    renderWithToast(
      <Table
        tableData={tableData as any}
        onRefresh={vi.fn()}
        actions={{ deleteRecord: { mutateAsync } } as any}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /context edit/i }));
    fireEvent.click(screen.getByRole('button', { name: /delete from edit record/i }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('edit-record-modal')).not.toBeInTheDocument());
  });

  it('clears active cell when clicking outside table', () => {
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /set active cell/i }));
    fireEvent.click(document.body);
    // no throw; active cell cleared via document listener
    expect(screen.getByTestId('virtualized-body')).toBeInTheDocument();
  });

  it('applies column widths from column and view config', () => {
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: {
        filters: [],
        sorts: [],
        groupBy: [],
        columnWidths: { 'col-1': 300, value: 180 },
      },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', width: 250, isSystem: false, system: false },
        { id: 'col-2', key: 'value', column_name: 'value', title: 'Value', type: 'number', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    const headers = screen.getAllByRole('columnheader');
    expect(headers[0].getAttribute('style')).toContain('300px');
    expect(headers[1].getAttribute('style')).toContain('180px');
  });

  it('groups empty values and sorts groups descending', () => {
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: {
        filters: [],
        sorts: [],
        groupBy: [{ column: 'name', direction: 'desc' }],
        columnWidths: {},
      },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(
      <Table
        tableData={
          {
            ...tableData,
            records: [
              { id: '1', name: 'Zed', value: 1, created_at: '', updated_at: '' },
              { id: '2', name: '', value: 2, created_at: '', updated_at: '' },
              { id: '3', name: 'Alpha', value: 3, created_at: '', updated_at: '' },
            ],
          } as any
        }
        onRefresh={vi.fn()}
      />
    );

    expect(screen.getByTestId('grouped-flag')).toHaveTextContent('yes');
  });

  it('estimates grouped item count when scrolling with expanded groups', () => {
    const loadNextPage = vi.fn();
    mockUseFrontendPagination.mockReturnValue({
      allLoadedData: [
        { id: '1', _meta: { id: '1' }, data: { name: 'Row 1', value: 10 } },
      ],
      loadNextPage,
      hasMore: true,
      isLoadingMore: false,
    });
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: {
        filters: [],
        sorts: [],
        groupBy: [{ column: 'name', direction: 'asc' }],
        columnWidths: {},
      },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /expand groups/i }));
    fireEvent.click(screen.getByRole('button', { name: /trigger scroll far/i }));
    expect(loadNextPage).toHaveBeenCalled();
  });

  it('ignores context menu on system column headers and handles drag over', () => {
    const handleColContextMenu = vi.fn();
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: false, rowId: null, x: 0, y: 0 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu,
      handleCloseColMenu: vi.fn(),
    });
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [], sorts: [], groupBy: [], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: '',
      setSearchTerm: vi.fn(),
      selectedSearchField: null,
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: true, system: true },
        { id: 'col-2', key: 'value', column_name: 'value', title: 'Value', type: 'number', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    const headers = screen.getAllByRole('columnheader');
    fireEvent.contextMenu(headers[0]);
    expect(handleColContextMenu).not.toHaveBeenCalled();
    fireEvent.dragOver(headers[1]);
  });

  it('opens and closes column dropdown and closes col menu', () => {
    const handleCloseColMenu = vi.fn();
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: false, rowId: null, x: 0, y: 0 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getAllByRole('button', { name: /open dropdown/i })[0]);
    expect(handleCloseColMenu).toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: /close dropdown/i })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: /edit column no anchor/i })[0]);
  });

  it('invokes column context menu edit and delete handlers', () => {
    const handleEditColumn = vi.fn();
    const handleDeleteColumn = vi.fn();
    const handleCloseColMenu = vi.fn();
    mockUseColumnManagement.mockReturnValue(
      columnMgmt({ handleEditColumn, handleDeleteColumn })
    );
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: false, rowId: null, x: 0, y: 0 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: true, colIndex: 0, x: 10, y: 10 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /col menu edit/i }));
    expect(handleEditColumn).toHaveBeenCalled();
    expect(handleCloseColMenu).toHaveBeenCalled();
  });

  it('deletes column from column context menu', () => {
    const handleDeleteColumn = vi.fn();
    const handleCloseColMenu = vi.fn();
    mockUseColumnManagement.mockReturnValue(columnMgmt({ handleDeleteColumn }));
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: false, rowId: null, x: 0, y: 0 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: true, colIndex: 0, x: 10, y: 10 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /col menu delete/i }));
    expect(handleDeleteColumn).toHaveBeenCalledWith('col-1');
    expect(handleCloseColMenu).toHaveBeenCalled();
  });

  it('closes new column portal when open', () => {
    const setIsColumnModalOpen = vi.fn();
    mockUseColumnManagement.mockReturnValue(
      columnMgmt({ isColumnModalOpen: true, setIsColumnModalOpen })
    );

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /close new column portal/i }));
    expect(setIsColumnModalOpen).toHaveBeenCalledWith(false);
  });

  it('closes delete confirm modal and shows formula warning message', () => {
    const setDeleteConfirmModalOpen = vi.fn();
    const setFormulaUsageWarning = vi.fn();
    mockUseColumnManagement.mockReturnValue(
      columnMgmt({
        deleteConfirmModalOpen: true,
        columnToDelete: 'col-1',
        setDeleteConfirmModalOpen,
        formulaUsageWarning: ['Formula A', 'Formula B'],
        setFormulaUsageWarning,
      })
    );

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    expect(screen.getByTestId('delete-confirm-message').textContent).toMatch(/formula field/i);
    fireEvent.click(screen.getByRole('button', { name: /close delete confirm/i }));
    expect(setDeleteConfirmModalOpen).toHaveBeenCalledWith(false);
    expect(setFormulaUsageWarning).toHaveBeenCalledWith(null);
  });

  it('closes update field confirm modal', () => {
    const setUpdateFieldConfirmModalOpen = vi.fn();
    const setPendingEditColumnChanges = vi.fn();
    mockUseColumnManagement.mockReturnValue(
      columnMgmt({
        updateFieldConfirmModalOpen: true,
        setUpdateFieldConfirmModalOpen,
        setPendingEditColumnChanges,
      })
    );

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /close update field confirm/i }));
    expect(setUpdateFieldConfirmModalOpen).toHaveBeenCalledWith(false);
    expect(setPendingEditColumnChanges).toHaveBeenCalledWith(null);
  });

  it('opens grid data operation modal and closes it', async () => {
    const closeActionModal = vi.fn();
    const resetActionModal = vi.fn();
    mockUseGridDataOperationModal.mockReturnValue({
      activeAction: { id: 'find_replace', label: 'Find & Replace' },
      isOpen: true,
      openActionModal: vi.fn(),
      closeActionModal,
      resetActionModal,
    });

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    expect(screen.getByTestId('grid-data-op-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close grid op/i }));
    expect(closeActionModal).toHaveBeenCalled();
    expect(resetActionModal).toHaveBeenCalled();
  });

  it('closes edit column modal via backdrop and modal onClose', async () => {
    const setEditModalOpen = vi.fn();
    const setEditColumn = vi.fn();
    const setEditColumnIndex = vi.fn();
    mockUseColumnManagement.mockReturnValue(
      columnMgmt({
        editColumn: { id: 'col-1', key: 'name', title: 'Name', type: 'text' },
        editColumnIndex: 0,
        editModalOpen: true,
        editModalPosition: { top: 10, left: 10 },
        setEditModalOpen,
        setEditColumn,
        setEditColumnIndex,
      })
    );

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    const closeBtn = await screen.findByRole('button', { name: /close new column modal/i });
    fireEvent.click(closeBtn);
    expect(setEditModalOpen).toHaveBeenCalledWith(false);
    expect(setEditColumn).toHaveBeenCalledWith(null);
    expect(setEditColumnIndex).toHaveBeenCalledWith(null);

    // Re-open path: backdrop mousedown
    setEditModalOpen.mockClear();
    setEditColumn.mockClear();
    setEditColumnIndex.mockClear();
    const backdrop = Array.from(document.querySelectorAll('div')).find(
      (el) => el.className === 'fixed inset-0 z-50'
    );
    if (backdrop) {
      fireEvent.mouseDown(backdrop);
      expect(setEditModalOpen).toHaveBeenCalledWith(false);
    }
  });

  it('applies drag/hover header styles when indices match', () => {
    mockUseColumnManagement.mockReturnValue(
      columnMgmt({ dragColumnIndex: 0, hoverColumnIndex: 0 })
    );

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    const header = screen.getAllByRole('columnheader')[0];
    expect(header.className).toContain('opacity-50');
    expect(header.className).toContain('bg-blue-50');
  });

  it('does not reorder columns when read-only drag is attempted', () => {
    const handleColumnDragStart = vi.fn();
    mockUseBaseAccess.mockReturnValue({
      isBaseReadOnly: () => true,
      canCreateColumn: () => false,
      canDeleteRecord: () => false,
      canUpdateRecord: () => false,
      canCreateRecord: () => false,
      canUpdateColumn: () => false,
      canDeleteColumn: () => false,
    });
    mockUseColumnManagement.mockReturnValue(columnMgmt({ handleColumnDragStart }));

    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    const headers = screen.getAllByRole('columnheader');
    fireEvent.dragStart(headers[0]);
    expect(handleColumnDragStart).not.toHaveBeenCalled();
  });
});

describe('Table - record form navigation, duplicate and uuid cells', () => {
  const threeRecords = {
    ...tableData,
    records: [
      { id: '1', name: 'Row 1', value: 10 },
      { id: '2', name: 'Row 2', value: 20 },
      { id: '3', name: 'Row 3', value: 30 },
    ],
  };

  const openContextMenuOn = (rowId: string) => {
    mockUseTableModals.mockReturnValue({
      contextMenu: { open: true, rowId, x: 10, y: 10 },
      handleContextMenu: vi.fn(),
      handleCloseContextMenu: vi.fn(),
      colMenu: { open: false, colIndex: null, x: 0, y: 0 },
      handleColContextMenu: vi.fn(),
      handleCloseColMenu: vi.fn(),
    });
  };

  const openRecordForm = () => {
    fireEvent.click(screen.getByRole('button', { name: /choose how to add a new row/i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'New row - Form' }));
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    setupDefaultMocks();
    (globalThis as any).ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    if (!Table) {
      ({ Table } = await import('../Table'));
    }
  }, 30000);

  it('steps through records from the new row form and back to the blank form', () => {
    const onRefresh = vi.fn();
    renderWithToast(<Table tableData={threeRecords as any} onRefresh={onRefresh} />);
    openRecordForm();

    expect(screen.getByTestId('create-record-modal')).toHaveAttribute('data-has-previous', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Success Create Record' }));
    expect(onRefresh).toHaveBeenCalled();

    // Previous from the blank form goes to the last record
    fireEvent.click(screen.getByRole('button', { name: 'Previous Create Record' }));
    let edit = screen.getByTestId('edit-record-modal');
    expect(edit).toHaveAttribute('data-record-id', '3');
    expect(edit).toHaveAttribute('data-has-previous', 'true');
    expect(edit).toHaveAttribute('data-has-next', 'true');
    expect(screen.queryByTestId('create-record-modal')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Previous Edit Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous Edit Record' }));
    edit = screen.getByTestId('edit-record-modal');
    expect(edit).toHaveAttribute('data-record-id', '1');
    expect(edit).toHaveAttribute('data-has-previous', 'false');

    // Previous on the first record stays there
    fireEvent.click(screen.getByRole('button', { name: 'Previous Edit Record' }));
    expect(screen.getByTestId('edit-record-modal')).toHaveAttribute('data-record-id', '1');

    fireEvent.click(screen.getByRole('button', { name: 'Next Edit Record' }));
    expect(screen.getByTestId('edit-record-modal')).toHaveAttribute('data-record-id', '2');

    fireEvent.click(screen.getByRole('button', { name: 'Success Edit Record' }));
    expect(onRefresh).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Next Edit Record' }));
    expect(screen.getByTestId('edit-record-modal')).toHaveAttribute('data-record-id', '3');

    // Next past the last record returns to the blank form
    fireEvent.click(screen.getByRole('button', { name: 'Next Edit Record' }));
    expect(screen.queryByTestId('edit-record-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('create-record-modal')).toBeInTheDocument();
  });

  it('closes the form record view and swallows refresh errors', () => {
    const onRefresh = vi.fn(() => {
      throw new Error('refresh boom');
    });
    renderWithToast(<Table tableData={threeRecords as any} onRefresh={onRefresh} />);
    openRecordForm();

    fireEvent.click(screen.getByRole('button', { name: 'Success Create Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous Create Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Success Edit Record' }));
    expect(screen.getByTestId('edit-record-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close Edit Record' }));
    expect(screen.queryByTestId('edit-record-modal')).not.toBeInTheDocument();
    expect(screen.queryByTestId('create-record-modal')).not.toBeInTheDocument();
  });

  it('deletes a record reached from the new row form and closes the form', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    renderWithToast(
      <Table tableData={threeRecords as any} onRefresh={vi.fn()} actions={{ deleteRecord: { mutateAsync } } as any} />
    );
    openRecordForm();
    fireEvent.click(screen.getByRole('button', { name: 'Previous Create Record' }));

    fireEvent.click(screen.getByRole('button', { name: /delete from edit record/i }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('edit-record-modal')).not.toBeInTheDocument());
  });

  it('does not move from the blank form when there are no records', () => {
    renderWithToast(<Table tableData={{ ...tableData, records: [] } as any} onRefresh={vi.fn()} />);
    openRecordForm();

    expect(screen.getByTestId('create-record-modal')).toHaveAttribute('data-has-previous', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Previous Create Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next Create Record' }));
    expect(screen.getByTestId('create-record-modal')).toBeInTheDocument();
    expect(screen.queryByTestId('edit-record-modal')).not.toBeInTheDocument();
  });

  it('steps through records in the edit record modal', () => {
    openContextMenuOn('2');
    renderWithToast(<Table tableData={threeRecords as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /context edit/i }));

    let edit = screen.getByTestId('edit-record-modal');
    expect(edit).toHaveAttribute('data-record-id', '2');
    expect(edit).toHaveAttribute('data-has-previous', 'true');
    expect(edit).toHaveAttribute('data-has-next', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Next Edit Record' }));
    edit = screen.getByTestId('edit-record-modal');
    expect(edit).toHaveAttribute('data-record-id', '3');
    expect(edit).toHaveAttribute('data-has-next', 'false');

    // Next on the last record stays there
    fireEvent.click(screen.getByRole('button', { name: 'Next Edit Record' }));
    expect(screen.getByTestId('edit-record-modal')).toHaveAttribute('data-record-id', '3');

    fireEvent.click(screen.getByRole('button', { name: 'Previous Edit Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous Edit Record' }));
    expect(screen.getByTestId('edit-record-modal')).toHaveAttribute('data-record-id', '1');
  });

  it('does not navigate the edit record modal when its record is not in the grid', () => {
    openContextMenuOn('missing');
    renderWithToast(<Table tableData={threeRecords as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /context edit/i }));

    const edit = screen.getByTestId('edit-record-modal');
    expect(edit).toHaveAttribute('data-has-previous', 'false');
    expect(edit).toHaveAttribute('data-has-next', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Previous Edit Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next Edit Record' }));
    expect(screen.getByTestId('edit-record-modal')).toBeInTheDocument();
  });

  it('duplicates a record from the row menu by sending only its id', async () => {
    mockDuplicateRow.mockResolvedValue({});
    const onRefresh = vi.fn();
    openContextMenuOn('2');
    renderWithToast(<Table tableData={threeRecords as any} onRefresh={onRefresh} />);
    expect(screen.getByTestId('context-menu')).toHaveAttribute('data-can-duplicate', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Context Duplicate' }));

    await waitFor(() => expect(mockDuplicateRow).toHaveBeenCalledWith({ model_id: 'tbl-1', row_id: 2 }));
    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalledWith('Record duplicated successfully', expect.anything()));
    expect(onRefresh).toHaveBeenCalled();
    expect(mockUpsertRow).not.toHaveBeenCalled();
  });

  it('duplicates a record whose id is a uuid', async () => {
    const id = '01a2c6eb-2136-787f-b42e-827992dc03d0';
    mockDuplicateRow.mockResolvedValue({});
    openContextMenuOn(id);
    renderWithToast(<Table tableData={{ ...threeRecords, records: [{ id, name: 'A' }] } as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Context Duplicate' }));

    await waitFor(() => expect(mockDuplicateRow).toHaveBeenCalledWith({ model_id: 'tbl-1', row_id: id }));
  });

  it('ignores a second duplicate while the first is being saved', async () => {
    let finish: (value: unknown) => void = () => {};
    mockDuplicateRow.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    openContextMenuOn('2');
    renderWithToast(<Table tableData={threeRecords as any} onRefresh={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Context Duplicate' });

    fireEvent.click(button);
    fireEvent.click(button);
    expect(mockDuplicateRow).toHaveBeenCalledTimes(1);

    finish({});
    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled());
    fireEvent.click(button);
    expect(mockDuplicateRow).toHaveBeenCalledTimes(2);
  });

  it('duplicates from the edit record modal and closes it', async () => {
    mockDuplicateRow.mockResolvedValue({});
    openContextMenuOn('2');
    renderWithToast(<Table tableData={threeRecords as any} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /context edit/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate From Edit Record' }));

    await waitFor(() => expect(mockDuplicateRow).toHaveBeenCalledWith({ model_id: 'tbl-1', row_id: 2 }));
    expect(screen.queryByTestId('edit-record-modal')).not.toBeInTheDocument();
  });

  it('keeps the copy as a draft until its own primary key is typed', async () => {
    mockUsePrimaryKey.mockReturnValue({ data: { column_ids: ['c-name'] } });
    mockUseTableConstraints.mockReturnValue({ data: [
      { id: 'u1', status: 'ok', columns: [{ id: 'c-email', title: 'Email' }] },
      { id: 'u2', status: 'missing', columns: [{ id: 'c-city', title: 'City' }] },
    ] });
    mockDuplicateRow.mockResolvedValue({ data: { record: { id: 9 } } });
    const table = {
      ...threeRecords,
      columns: [
        { id: 'c-name', title: 'Name', column_name: 'name', uidt: 'text', order_index: 0 },
        { id: 'c-email', title: 'Email', column_name: 'email', uidt: 'email', order_index: 1 },
        { id: 'c-city', title: 'City', column_name: 'city', uidt: 'text', order_index: 2 },
      ],
      records: [{ id: 1, name: 'A', email: 'a@x.com', city: 'Pune' }],
    };
    openContextMenuOn('1');
    renderWithToast(<Table tableData={table as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Context Duplicate' }));
    expect(mockDuplicateRow).not.toHaveBeenCalled();
    expect(screen.getByTestId('invalid-cells').textContent).toContain('Required: part of the primary key');

    fireEvent.click(screen.getByRole('button', { name: 'Fill Last Name' }));
    await waitFor(() => expect(mockDuplicateRow).toHaveBeenCalledWith({ model_id: 'tbl-1', row_id: 1, values: { 'c-name': 'HR' } }), { timeout: 2000 });
    expect(mockUpsertRow).not.toHaveBeenCalled();
  });

  it('shows the links an unsaved copy will get', () => {
    mockUsePrimaryKey.mockReturnValue({ data: { column_ids: ['c-name'] } });
    const link = (id: string, type: string, role: string, i: number) => ({
      id, title: id, column_name: id, uidt: 'links', order_index: i, meta: { entity_role: role, relation: { type, with: 't2' } },
    });
    const table = {
      ...threeRecords,
      model: { id: 'tbl-links', base_id: 'base-1' }, // unsaved copies are kept per table, also between tests
      columns: [
        { id: 'c-name', title: 'Name', column_name: 'name', uidt: 'text', order_index: 0 },
        link('dept', 'has-many', 'target', 1), link('laptop', 'one-to-one', 'source', 2),
      ],
      records: [{ id: 1, name: 'A', dept: [{ id: 71 }], laptop: [{ id: 72 }] }],
    };
    openContextMenuOn('1');
    renderWithToast(<Table tableData={table as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Context Duplicate' }));

    const copy = screen.getByTestId('last-row').textContent;
    expect(copy).toContain('draft-');
    expect(copy).toContain('71');
    expect(copy).not.toContain('72');
  });

  it('does not duplicate a row that is not saved yet', () => {
    openContextMenuOn('draft-1');
    renderWithToast(<Table tableData={threeRecords as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Context Duplicate' }));

    expect(mockDuplicateRow).not.toHaveBeenCalled();
  });

  it('shows an error toast when duplicating a record fails', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockDuplicateRow.mockRejectedValue(new Error('boom'));
    renderWithToast(<Table tableData={threeRecords as any} onRefresh={vi.fn()} />);
    openRecordForm();
    fireEvent.click(screen.getByRole('button', { name: 'Previous Create Record' }));

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate From Edit Record' }));

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ title: 'Error' })));
    expect(consoleSpy).toHaveBeenCalledWith('Failed to duplicate record', expect.any(Error));
    expect(screen.queryByTestId('edit-record-modal')).not.toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('refuses an invalid value in a manual uuid cell', () => {
    const uuidTable = {
      ...tableData,
      columns: [
        { id: 'col-1', title: 'Name', column_name: 'name', uidt: 'uuid', meta: { idGeneration: { mode: 'manual' } }, order_index: 0 },
      ],
    };
    renderWithToast(<Table tableData={uuidTable as any} onRefresh={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Fill Last Name' }));

    expect(mockToastError).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ title: 'Invalid UUID' }));
    expect(mockHandleCellChange).not.toHaveBeenCalled();
  });

  it('locks auto uuid and id columns and keeps the legacy Title column searchable', () => {
    mockUseTableViewConfig.mockReturnValue({
      ...mockUseTableViewConfig(),
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
        { id: 'col-u', key: 'ref', column_name: 'ref', title: 'Ref', type: 'uuid', uidt: 'uuid', meta: { idGeneration: { mode: 'auto' } }, isSystem: false, system: false },
      ],
    });
    const legacyTable = {
      ...tableData,
      columns: [
        { id: 'col-id', title: 'Id', column_name: 'id', uidt: 'number', order_index: 0 },
        { id: 'col-t', title: 'Title', column_name: 'title', uidt: 'SingleLineText', system: true, order_index: 1 },
        { id: 'col-u', title: 'Ref', column_name: 'ref', uidt: 'uuid', meta: { idGeneration: { mode: 'auto' } }, order_index: 2 },
      ],
    };
    const { container } = renderWithToast(<Table tableData={legacyTable as any} onRefresh={vi.fn()} />);

    expect(container.querySelectorAll('.lucide-lock').length).toBeGreaterThan(0);
  });
});

describe('Table - Enter on last row adds a row', () => {
  const twoRecords = {
    ...tableData,
    records: [...tableData.records, { id: '2', name: 'Row 2', value: 20 }],
  };
  const columnsWithFirstKey = (key: string) => [
    { id: 'col-x', key, column_name: key, title: key, type: 'text', isSystem: false, system: false },
    { id: 'col-2', key: 'value', column_name: 'value', title: 'Value', type: 'number', isSystem: false, system: false },
  ];

  let loadNextPage: ReturnType<typeof vi.fn>;
  let scrollIntoView: ReturnType<typeof vi.fn>;

  const overrideViewConfig = (overrides: Record<string, unknown>) => {
    const base = mockUseTableViewConfig();
    mockUseTableViewConfig.mockReturnValue({ ...base, ...overrides });
  };

  const renderTable = (props: Record<string, unknown>) => {
    const qc = new QueryClient();
    const wrap = (p: Record<string, unknown>) => (
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <Table tableData={tableData as any} onRefresh={vi.fn()} {...p} />
        </ToastProvider>
      </QueryClientProvider>
    );
    const utils = render(wrap(props));
    return { ...utils, rerenderTable: (p: Record<string, unknown>) => utils.rerender(wrap(p)) };
  };

  const pressEnter = (label: string, init: Record<string, unknown> = {}) =>
    fireEvent.keyDown(screen.getByLabelText(label), { key: 'Enter', ...init });

  beforeEach(async () => {
    vi.clearAllMocks();
    setupDefaultMocks();
    (globalThis as any).ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    if (!(globalThis as any).CSS?.escape) {
      (globalThis as any).CSS = { ...(globalThis as any).CSS, escape: (s: string) => s };
    }
    scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView as any;
    loadNextPage = vi.fn();
    mockUseFrontendPagination.mockImplementation(({ data }: any) => ({
      allLoadedData: data,
      loadNextPage,
      hasMore: false,
      isLoadingMore: false,
    }));
    if (!Table) {
      ({ Table } = await import('../Table'));
    }
  }, 30000);

  it('creates a row and opens the first cell of the new row for editing', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    const onRefresh = vi.fn();
    const { rerenderTable } = renderTable({ actions: { addRow: { mutateAsync } }, onRefresh });

    pressEnter('input-name-1');
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ model_id: 'tbl-1' }));
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());

    rerenderTable({ tableData: twoRecords, actions: { addRow: { mutateAsync } }, onRefresh });

    await waitFor(() => expect(mockCellEditClick).toHaveBeenCalledWith('2', 'name'));
    expect(scrollIntoView).toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText('edit-name-2'));
  });

  it('focuses the cell itself when it has no edit trigger', async () => {
    overrideViewConfig({ visibleColumns: columnsWithFirstKey('value') });
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    const { rerenderTable } = renderTable({ actions: { addRow: { mutateAsync } } });

    pressEnter('input-name-1');
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    rerenderTable({ tableData: twoRecords, actions: { addRow: { mutateAsync } } });

    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('cell-value-2')));
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });

  it('gives up after retrying when the new cell never renders', async () => {
    overrideViewConfig({ visibleColumns: columnsWithFirstKey('missing') });
    const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame');
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    const { rerenderTable } = renderTable({ actions: { addRow: { mutateAsync } } });

    pressEnter('input-name-1');
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    rerenderTable({ tableData: twoRecords, actions: { addRow: { mutateAsync } } });

    await waitFor(() => expect(rafSpy.mock.calls.length).toBeGreaterThanOrEqual(11), { timeout: 3000 });
    expect(scrollIntoView).not.toHaveBeenCalled();
    rafSpy.mockRestore();
  });

  it('ignores Enter outside a text field of the last row', () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    renderTable({ tableData: twoRecords, actions: { addRow: { mutateAsync } } });

    pressEnter('input-name-1'); // not the last row
    pressEnter('input-name-2', { shiftKey: true });
    pressEnter('input-name-2', { isComposing: true });
    fireEvent.keyDown(screen.getByLabelText('input-name-2'), { key: 'a' });
    pressEnter('color-name-2'); // non-text input
    pressEnter('edit-name-2'); // not an input

    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('ignores Enter when more rows remain to be loaded', () => {
    mockUseFrontendPagination.mockImplementation(({ data }: any) => ({
      allLoadedData: data,
      loadNextPage,
      hasMore: true,
      isLoadingMore: false,
    }));
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    renderTable({ actions: { addRow: { mutateAsync } } });

    pressEnter('input-name-1');
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it.each([
    ['the base is read-only', { isBaseReadOnly: () => true }],
    ['the user cannot create records', { canCreateRecord: () => false }],
  ])('ignores Enter when %s', (_label, access) => {
    mockUseBaseAccess.mockReturnValue({ ...mockUseBaseAccess(), ...access });
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    renderTable({ actions: { addRow: { mutateAsync } } });

    pressEnter('input-name-1');
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('does not create a second row while one is pending', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    renderTable({ actions: { addRow: { mutateAsync } } });

    pressEnter('input-name-1');
    pressEnter('input-name-1');
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
  });

  it('allows retrying after the add row request fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const mutateAsync = vi.fn().mockRejectedValue(new Error('fail'));
    renderTable({ actions: { addRow: { mutateAsync } } });

    pressEnter('input-name-1');
    await waitFor(() => expect(mockToastError).toHaveBeenCalled());
    pressEnter('input-name-1');
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2));
  });

  it('does nothing when no add row action is provided', async () => {
    renderTable({});
    pressEnter('input-name-1');
    await waitFor(() => expect(mockToastSuccess).not.toHaveBeenCalled());
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it('drops the pending row when it is hidden by the current search', async () => {
    overrideViewConfig({ searchTerm: 'Row', selectedSearchField: { key: 'name' } });
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    const { rerenderTable } = renderTable({ actions: { addRow: { mutateAsync } } });

    pressEnter('input-name-1');
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());

    const hiddenRecord = { ...tableData, records: [...tableData.records, { id: '2', name: 'Other', value: 20 }] };
    rerenderTable({ tableData: hiddenRecord, actions: { addRow: { mutateAsync } } });
    // Pending state is cleared, so a later visible record is not auto-focused
    rerenderTable({
      tableData: { ...hiddenRecord, records: [...hiddenRecord.records, { id: '3', name: 'Row 3', value: 30 }] },
      actions: { addRow: { mutateAsync } },
    });

    await new Promise(resolve => setTimeout(resolve, 50));
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });

  it('loads the next page when the new row is not loaded yet', async () => {
    mockUseFrontendPagination.mockImplementation(({ data }: any) => ({
      allLoadedData: data.slice(0, 1),
      loadNextPage,
      hasMore: data.length > 1,
      isLoadingMore: false,
    }));
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    const { rerenderTable } = renderTable({ actions: { addRow: { mutateAsync } } });

    pressEnter('input-name-1');
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    rerenderTable({ tableData: twoRecords, actions: { addRow: { mutateAsync } } });

    await waitFor(() => expect(loadNextPage).toHaveBeenCalled());
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });
});

describe('Table - keyboard navigation', () => {
  const threeRecords = {
    ...tableData,
    records: [
      ...tableData.records,
      { id: '2', name: 'Row 2', value: 20 },
      { id: '3', name: 'Row 3', value: 30 },
    ],
  };

  const renderGrid = (props: Record<string, unknown> = {}) => {
    const qc = new QueryClient();
    return render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <Table tableData={threeRecords as any} onRefresh={vi.fn()} {...props} />
        </ToastProvider>
      </QueryClientProvider>
    );
  };

  const press = (label: string, key: string, init: Record<string, unknown> = {}) =>
    fireEvent.keyDown(screen.getByLabelText(label), { key, ...init });

  const expectFocus = (label: string) =>
    waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(label)));

  beforeEach(async () => {
    vi.clearAllMocks();
    setupDefaultMocks();
    (globalThis as any).ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    if (!(globalThis as any).CSS?.escape) {
      (globalThis as any).CSS = { ...(globalThis as any).CSS, escape: (s: string) => s };
    }
    Element.prototype.scrollIntoView = vi.fn() as any;
    mockUseFrontendPagination.mockImplementation(({ data }: any) => ({
      allLoadedData: data,
      loadNextPage: vi.fn(),
      hasMore: false,
      isLoadingMore: false,
    }));
    if (!Table) {
      ({ Table } = await import('../Table'));
    }
  }, 30000);

  it('Enter moves to the same column of the next row and opens it for editing', async () => {
    renderGrid();
    expect(press('input-name-1', 'Enter')).toBe(false);
    await waitFor(() => expect(mockCellEditClick).toHaveBeenCalledWith('2', 'name'));
    await expectFocus('edit-name-2');
  });

  it('Shift+Enter moves to the previous row and opens it for editing', async () => {
    renderGrid();
    press('input-name-3', 'Enter', { shiftKey: true });
    await waitFor(() => expect(mockCellEditClick).toHaveBeenCalledWith('2', 'name'));
    await expectFocus('edit-name-2');
  });

  it('Shift+Enter on the first row stays put', async () => {
    renderGrid();
    expect(press('input-name-1', 'Enter', { shiftKey: true })).toBe(false);
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });

  it('Tab moves to the next cell, wraps to the next row, and Shift+Tab reverses it', async () => {
    renderGrid();
    press('input-name-1', 'Tab');
    await expectFocus('cell-value-1');
    // last column wraps to the first column of the next row
    press('cell-value-1', 'Tab');
    await waitFor(() => expect(mockCellEditClick).toHaveBeenCalledWith('2', 'name'));
    // first column wraps back to the last column of the previous row
    press('input-name-2', 'Tab', { shiftKey: true });
    await expectFocus('cell-value-1');
    press('cell-value-2', 'Tab', { shiftKey: true });
    await expectFocus('edit-name-2');
  });

  it('Tab on the very last cell and Shift+Tab on the very first cell leave the grid', () => {
    renderGrid();
    expect(press('cell-value-3', 'Tab')).toBe(true);
    expect(press('input-name-1', 'Tab', { shiftKey: true })).toBe(true);
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });

  it('arrow keys move between cells without entering edit mode', async () => {
    renderGrid();
    press('input-name-1', 'ArrowDown');
    await expectFocus('edit-name-2');
    press('input-name-2', 'ArrowRight'); // empty input: caret is at both edges
    await expectFocus('cell-value-2');
    press('cell-value-2', 'ArrowUp');
    await expectFocus('cell-value-1');
    press('cell-value-1', 'ArrowLeft');
    await expectFocus('edit-name-1');
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });

  it('arrow keys stay put at the grid edges', async () => {
    renderGrid();
    expect(press('edit-name-1', 'ArrowUp')).toBe(false);
    expect(press('edit-name-1', 'ArrowLeft')).toBe(false);
    expect(press('cell-value-3', 'ArrowDown')).toBe(false);
    expect(press('cell-value-3', 'ArrowRight')).toBe(false);
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(document.activeElement).toBe(document.body);
  });

  it('Left/Right only navigate from a text input at the caret edge', () => {
    renderGrid();
    const input = screen.getByLabelText('input-name-2') as HTMLInputElement;
    input.value = 'abc';

    input.setSelectionRange(1, 1);
    expect(fireEvent.keyDown(input, { key: 'ArrowLeft' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true);
    input.setSelectionRange(0, 3);
    expect(fireEvent.keyDown(input, { key: 'ArrowLeft' })).toBe(true);
    input.setSelectionRange(0, 0);
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true);
    input.setSelectionRange(3, 3);
    expect(fireEvent.keyDown(input, { key: 'ArrowLeft' })).toBe(true);

    input.setSelectionRange(0, 0);
    expect(fireEvent.keyDown(input, { key: 'ArrowLeft' })).toBe(false);
    input.setSelectionRange(3, 3);
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(false);
  });

  it('ignores arrows from non-text inputs and with Shift', () => {
    renderGrid();
    expect(press('color-name-2', 'ArrowDown')).toBe(true);
    expect(press('input-name-2', 'ArrowDown', { shiftKey: true })).toBe(true);
  });

  it('ignores unrelated keys, modifier combos, composition and keys outside a cell', () => {
    renderGrid();
    expect(press('input-name-1', 'a')).toBe(true);
    expect(press('input-name-1', 'Enter', { ctrlKey: true })).toBe(true);
    expect(press('input-name-1', 'Enter', { isComposing: true })).toBe(true);
    expect(fireEvent.keyDown(screen.getByText('Fill Last Name'), { key: 'Tab' })).toBe(true);
    expect(press('color-name-1', 'Enter')).toBe(true);
    expect(press('edit-name-1', 'Enter')).toBe(true);
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });

  it('closes popups left open on the cell being left', () => {
    renderGrid();
    const onMouseDown = vi.fn();
    document.addEventListener('mousedown', onMouseDown);
    press('input-name-1', 'Tab');
    document.removeEventListener('mousedown', onMouseDown);
    expect(onMouseDown).toHaveBeenCalledTimes(1);
  });

  it('only focuses cells whose editor would change the value or open a modal', async () => {
    const base = mockUseTableViewConfig();
    mockUseTableViewConfig.mockReturnValue({
      ...base,
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'rating', isSystem: false, system: false },
        base.visibleColumns[1],
      ],
    });
    renderGrid();
    press('input-name-1', 'Enter');
    await expectFocus('edit-name-2');
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });

  it('Enter continues from the first column when the cell column is not visible', async () => {
    const base = mockUseTableViewConfig();
    mockUseTableViewConfig.mockReturnValue({ ...base, visibleColumns: [base.visibleColumns[1]] });
    renderGrid();
    press('input-name-1', 'Enter');
    await expectFocus('cell-value-2');
    expect(press('input-name-1', 'Tab')).toBe(true);
  });

  it('does nothing when there are no visible columns', () => {
    const base = mockUseTableViewConfig();
    mockUseTableViewConfig.mockReturnValue({ ...base, visibleColumns: [] });
    renderGrid();
    expect(press('input-name-1', 'Enter')).toBe(true);
  });

  it('Enter on the last row does not create a row when it is not allowed', () => {
    mockUseBaseAccess.mockReturnValue({ ...mockUseBaseAccess(), canCreateRecord: () => false });
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    renderGrid({ actions: { addRow: { mutateAsync } } });
    expect(press('input-name-3', 'Enter')).toBe(false);
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('reads the column type from uidt and defaults to text when none is set', async () => {
    const base = mockUseTableViewConfig();
    mockUseTableViewConfig.mockReturnValue({
      ...base,
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', uidt: 'rating', isSystem: false, system: false },
        { id: 'col-2', key: 'value', column_name: 'value', title: 'Value', isSystem: false, system: false },
      ],
    });
    renderGrid();
    press('input-name-1', 'Enter');
    await expectFocus('edit-name-2');
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });

  it('navigates grouped tables through the rendered rows and never creates a row', async () => {
    const base = mockUseTableViewConfig();
    mockUseTableViewConfig.mockReturnValue({
      ...base,
      viewConfigState: { filters: [], sorts: [], groupBy: [{ column: 'name', direction: 'asc' }], columnWidths: {} },
    });
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    renderGrid({ actions: { addRow: { mutateAsync } } });
    expect(screen.getByTestId('grouped-flag')).toHaveTextContent('yes');

    press('input-name-1', 'Enter');
    await waitFor(() => expect(mockCellEditClick).toHaveBeenCalledWith('2', 'name'));
    press('input-name-3', 'Enter');
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('Add row button creates a row once and opens its first cell for editing', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    const { rerender } = renderGrid({ actions: { addRow: { mutateAsync } } });
    const addButton = screen.getAllByTitle('Add row')[0];

    fireEvent.click(addButton);
    fireEvent.click(addButton); // ignored while the first request is pending
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));

    const withNewRow = { ...threeRecords, records: [...threeRecords.records, { id: '4', name: 'Row 4', value: 40 }] };
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <Table tableData={withNewRow as any} onRefresh={vi.fn()} actions={{ addRow: { mutateAsync } } as any} />
        </ToastProvider>
      </QueryClientProvider>
    );
    await waitFor(() => expect(mockCellEditClick).toHaveBeenCalledWith('4', 'name'));
  });

  it('Add row button stops waiting when the row could not be created', async () => {
    const mutateAsync = vi.fn().mockRejectedValue(new Error('nope'));
    renderGrid({ actions: { addRow: { mutateAsync } } });
    fireEvent.click(screen.getAllByTitle('Add row')[0]);
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    await new Promise(resolve => setTimeout(resolve, 30));
    // pending state was cleared, so the button works again
    fireEvent.click(screen.getAllByTitle('Add row')[0]);
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2));
  });

  it('ignores a refresh that brings no new row, and has nothing to focus without columns', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    const wrap = (data: any) => (
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <Table tableData={data} onRefresh={vi.fn()} actions={{ addRow: { mutateAsync } } as any} />
        </ToastProvider>
      </QueryClientProvider>
    );
    const { rerender } = render(wrap(threeRecords));
    fireEvent.click(screen.getAllByTitle('Add row')[0]);
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));

    rerender(wrap({ ...threeRecords, records: [...threeRecords.records] })); // same rows
    const base = mockUseTableViewConfig();
    mockUseTableViewConfig.mockReturnValue({ ...base, visibleColumns: [] });
    rerender(wrap({ ...threeRecords, records: [...threeRecords.records, { id: '4', name: 'Row 4', value: 40 }] }));

    await new Promise(resolve => setTimeout(resolve, 50));
    expect(mockCellEditClick).not.toHaveBeenCalled();
  });

  it('scrolls to a row that is not rendered yet and gives up after retrying', async () => {
    const base = mockUseTableViewConfig();
    mockUseTableViewConfig.mockReturnValue({
      ...base,
      visibleColumns: [
        base.visibleColumns[0],
        { id: 'col-x', key: 'missing', column_name: 'missing', title: 'Missing', type: 'text', isSystem: false, system: false },
      ],
    });
    const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame');
    renderGrid();
    press('input-name-1', 'Tab');
    await waitFor(() => expect(rafSpy.mock.calls.length).toBeGreaterThanOrEqual(11), { timeout: 3000 });
    expect(mockCellEditClick).not.toHaveBeenCalled();
    rafSpy.mockRestore();
  });

  it('Enter on the last row creates a row in the same column through the usual flow', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    renderGrid({ actions: { addRow: { mutateAsync } } });
    press('input-name-3', 'Enter');
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ model_id: 'tbl-1' }));
  });
});

describe('Table - column header double click', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    setupDefaultMocks();
    (globalThis as any).ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    if (!Table) {
      ({ Table } = await import('../Table'));
    }
  }, 30000);

  const withColumnHandlers = () => {
    const handleEditColumn = vi.fn();
    const handleCloseColMenu = vi.fn();
    mockUseColumnManagement.mockReturnValue({ ...mockUseColumnManagement(), handleEditColumn });
    mockUseTableModals.mockReturnValue({ ...mockUseTableModals(), handleCloseColMenu });
    return { handleEditColumn, handleCloseColMenu };
  };

  it('opens the edit column popup anchored to the header', () => {
    const { handleEditColumn, handleCloseColMenu } = withColumnHandlers();
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    const header = screen.getAllByRole('columnheader')[0];
    fireEvent.doubleClick(header);

    expect(handleCloseColMenu).toHaveBeenCalled();
    expect(handleEditColumn).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'name' }),
      0,
      { target: header },
    );
  });

  it('ignores double clicks on buttons inside the header', () => {
    const { handleEditColumn } = withColumnHandlers();
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.doubleClick(screen.getAllByRole('button', { name: /open dropdown/i })[0]);
    expect(handleEditColumn).not.toHaveBeenCalled();
  });

  it('ignores double clicks when the user cannot update columns', () => {
    const { handleEditColumn } = withColumnHandlers();
    mockUseBaseAccess.mockReturnValue({ ...mockUseBaseAccess(), canUpdateColumn: () => false });
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.doubleClick(screen.getAllByRole('columnheader')[0]);
    expect(handleEditColumn).not.toHaveBeenCalled();
  });

  it('ignores double clicks on system columns', () => {
    const { handleEditColumn } = withColumnHandlers();
    const base = mockUseTableViewConfig();
    mockUseTableViewConfig.mockReturnValue({
      ...base,
      visibleColumns: base.visibleColumns.map((c: any, i: number) => (i === 0 ? { ...c, isSystem: true, system: true } : c)),
    });
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);

    fireEvent.doubleClick(screen.getAllByRole('columnheader')[0]);
    expect(handleEditColumn).not.toHaveBeenCalled();
  });
});

describe('Table - search on a decimal column', () => {
  const decimalData = {
    model: { id: 'tbl-1', base_id: 'base-1' },
    columns: [
      { id: 'col-1', title: 'Name', column_name: 'name', uidt: 'text', order_index: 0 },
      { id: 'col-2', title: 'Price', column_name: 'price', uidt: 'decimal', order_index: 1 },
    ],
    records: [
      { id: '1', name: 'A', price: 73.09 },
      { id: '2', name: 'B', price: null },
      { id: '3', name: 'C', price: 'abc' },
      { id: '4', name: 'D', price: 12.5 },
    ],
    views: [{ id: 'view-1', type: 'grid', meta: {} }],
  };

  const renderSearch = (term: string, decimals: number | null) => {
    vi.mocked(getDisplayDecimals).mockReturnValue(decimals);
    mockUseFrontendPagination.mockImplementation(({ data }: any) => ({
      allLoadedData: data,
      loadNextPage: vi.fn(),
      hasMore: false,
      isLoadingMore: false,
    }));
    mockUseTableViewConfig.mockReturnValue({
      viewConfigState: { filters: [], sorts: [], groupBy: [], columnWidths: {} },
      setViewConfigState: vi.fn(),
      searchTerm: term,
      setSearchTerm: vi.fn(),
      selectedSearchField: { key: 'price' },
      setSelectedSearchField: vi.fn(),
      realTimeFilter: null,
      localFieldConfig: {},
      visibleColumns: [
        { id: 'col-1', key: 'name', column_name: 'name', title: 'Name', type: 'text', isSystem: false, system: false },
        { id: 'col-2', key: 'price', column_name: 'price', title: 'Price', type: 'decimal', isSystem: false, system: false },
      ],
      handleAddFilter: vi.fn(),
      handleRemoveFilter: vi.fn(),
      handleUpdateFilter: vi.fn(),
      handleGroupByChange: vi.fn(),
      handleSortChange: vi.fn(),
      handleEnsureAllFieldsRegistered: vi.fn(),
      handleFieldToggle: vi.fn(),
      handleFieldOrderChange: vi.fn(),
      updateViewConfigBackend: vi.fn(),
    });
    renderWithToast(<Table tableData={decimalData as any} onRefresh={vi.fn()} />);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    setupDefaultMocks();
  });

  afterEach(() => {
    vi.mocked(getDisplayDecimals).mockReturnValue(null);
  });

  it('finds a decimal by the value the column shows (73.09 shows 73.1)', () => {
    renderSearch('73.1', 1);
    expect(screen.getByTestId('row-count')).toHaveTextContent('1');
  });

  it('still finds a decimal by its stored value', () => {
    renderSearch('73.09', 1);
    expect(screen.getByTestId('row-count')).toHaveTextContent('1');
  });

  it('does not match an empty or non-numeric cell by the shown value', () => {
    renderSearch('0.0', 1);
    expect(screen.getByTestId('row-count')).toHaveTextContent('0');
  });

  it('searches a column that shows its value as it is only by the stored value', () => {
    renderSearch('73.1', null);
    expect(screen.getByTestId('row-count')).toHaveTextContent('0');
  });
});

describe('Table - auto-scroll while dragging a column near the edge', () => {
  let rafCallbacks: FrameRequestCallback[];
  let rectSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    setupDefaultMocks();
    rafCallbacks = [];
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined);
    rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0, right: 1000, top: 0, bottom: 500, width: 1000, height: 500, x: 0, y: 0, toJSON: () => ({}),
    } as DOMRect);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // jsdom has no DragEvent, so the pointer position is put on the event by hand
  const dragOverAt = (target: HTMLElement, clientX: number) => {
    const event = createEvent.dragOver(target);
    Object.defineProperty(event, 'clientX', { value: clientX });
    fireEvent(target, event);
  };

  const startDrag = () => {
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    fireEvent.dragStart(screen.getAllByRole('columnheader')[0]);
    return document.querySelector('[data-scroll-container="table"]') as HTMLElement;
  };

  it('does nothing when no column is being dragged', () => {
    renderWithToast(<Table tableData={tableData as any} onRefresh={vi.fn()} />);
    const container = document.querySelector('[data-scroll-container="table"]') as HTMLElement;
    dragOverAt(container, 5);
    expect(rafCallbacks).toHaveLength(0);
  });

  it('scrolls left near the left edge and keeps going frame after frame', () => {
    const container = startDrag();
    container.scrollLeft = 100;
    dragOverAt(container, 10);
    expect(rafCallbacks).toHaveLength(1);
    rafCallbacks[0](0);
    expect(container.scrollLeft).toBeLessThan(100);
    // the next frame is already asked for
    expect(rafCallbacks).toHaveLength(2);
    // a second dragover does not start a second loop
    dragOverAt(container, 12);
    expect(rafCallbacks).toHaveLength(2);
  });

  it('scrolls right near the right edge', () => {
    const container = startDrag();
    container.scrollLeft = 0;
    dragOverAt(container, 995);
    rafCallbacks[0](0);
    expect(container.scrollLeft).toBeGreaterThan(0);
  });

  it('stops when the pointer leaves the edge zone', () => {
    const container = startDrag();
    dragOverAt(container, 10);
    dragOverAt(container, 500);
    const before = container.scrollLeft;
    rafCallbacks[0](0);
    expect(container.scrollLeft).toBe(before);
    // no new frame is asked for once the speed is 0
    expect(rafCallbacks).toHaveLength(1);
  });

  it('cancels the pending frame on drop', () => {
    const container = startDrag();
    dragOverAt(container, 10);
    fireEvent.drop(container);
    expect(globalThis.cancelAnimationFrame).toHaveBeenCalled();
  });

  it('does not start scrolling in the middle of the grid', () => {
    const container = startDrag();
    dragOverAt(container, 500);
    expect(rafCallbacks).toHaveLength(0);
    expect(rectSpy).toHaveBeenCalled();
  });
});
