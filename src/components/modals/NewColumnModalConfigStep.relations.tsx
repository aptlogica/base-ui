// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import AdvancedDropdown from '../../components/common/dropdown/AdvancedDropdown';
import { renderDescriptionToggle } from './NewColumnModalConfigStep';
import { getFieldNameLengthError, MAX_FIELD_NAME_LENGTH } from './NewColumnModal.logic';

const getRelationButtonClass = (isEditing: boolean, isSelected: boolean) =>
  `p-3 min-h-[150px] rounded-xl border-2 transition-all ${isEditing
    ? 'opacity-50 cursor-not-allowed'
    : 'hover:bg-gray-50'
  } ${isSelected
    ? 'text-(--color-text-primary) rounded-xl border-(--color-border-brand)'
    : 'text-(--color-text-primary) border'
  }`;

export function renderRelationsConfigStep(props: any) {
  const {
    selectedType,
    isLinksFieldEditing,
    relationType,
    setRelationType,
    tables,
    selectedTableId,
    setSelectedTableId,
    selectedTable,
    setSelectedTable,
    inverseTitle,
    setInverseTitle,
    displayColumnId,
    setDisplayColumnId,
    displayColumnOptions,
    isLinkTargetLoading,
    isSelfLink,
    currentTableId,
    showDescription,
    setShowDescription,
    description,
    setDescription,
    linkFields,
    targetTableFields,
    selectedRelationId,
    setSelectedRelationId,
    selectedLookupColumnId,
    setSelectedLookupColumnId,
    setHasUserModifiedLookupColumn,
    isTargetTableLoading,
  } = props;
  const inverseTitleError = getFieldNameLengthError(inverseTitle || '');

  switch (selectedType?.key) {
    case 'links':
      return (
        <>
          <div className="mb-4">
            <div className="mb-2">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-sm font-medium text-(--color-text-tertiary)">Relation Type</span>
              </div>
              <div className="text-xs text-gray-500 bg-gray-50 border rounded-xl p-2 mb-2">
                <span className="font-medium text-gray-700">What is a Link?</span> A link creates a relationship between tables to reference related records.
                Example: link "Orders" to "Customers" to see which customer placed each order.
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isLinksFieldEditing}
                className={getRelationButtonClass(isLinksFieldEditing, relationType === 'one-to-one')}
                onClick={() => !isLinksFieldEditing && setRelationType('one-to-one')}
                title="Each record in this table links to exactly one record in the target table, and vice versa"
              >
                <div className="flex h-full flex-col items-center gap-2">
                  <div className="w-9 h-9 p-1 rounded-full bg-purple-100 flex items-center justify-center">
                    <img src="/assets/one-to-one.svg" alt="one-to-one-relation" className="w-5 h-5 block" />
                  </div>
                  <span className="text-xs font-medium">One to One</span>
                  <p className="text-xs text-gray-500 text-center mt-1 px-1 leading-5">
                    Each record links to exactly one related record
                  </p>
                </div>
              </button>
              <button
                type="button"
                disabled={isLinksFieldEditing}
                className={getRelationButtonClass(isLinksFieldEditing, relationType === 'has-many')}
                onClick={() => !isLinksFieldEditing && setRelationType('has-many')}
                title="Each record in this table can link to multiple records in the target table"
              >
                <div className="flex h-full flex-col items-center gap-2">
                  <div className="w-9 h-9 p-1 rounded-full bg-orange-100 flex items-center justify-center">
                    <img src="/assets/one-to-many.svg" alt="one-to-many-relation" className="w-5 h-5 block" />
                  </div>
                  <span className="text-xs font-medium">Has Many</span>
                  <p className="text-xs text-gray-500 text-center mt-1 px-1 leading-5">
                    One record can link to many related records
                  </p>
                </div>
              </button>
              <button
                type="button"
                disabled={isLinksFieldEditing}
                className={getRelationButtonClass(isLinksFieldEditing, relationType === 'many-to-many')}
                onClick={() => !isLinksFieldEditing && setRelationType('many-to-many')}
                title="Records in both tables can link to multiple records in the other table"
              >
                <div className="flex h-full flex-col items-center gap-2">
                  <div className="w-9 h-9 p-1 rounded-full bg-pink-100 flex items-center justify-center">
                    <img src="/assets/many-to-many.svg" alt="many-to-many-relation" className="w-5 h-5 block" />
                  </div>
                  <span className="text-xs font-medium">Many to Many</span>
                  <p className="text-xs text-gray-500 text-center mt-1 px-1 leading-5">
                    Multiple records link to multiple related records
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="mb-4">
            <div className="mb-2 text-sm font-medium text-(--color-text-tertiary)">Target Table</div>
            <AdvancedDropdown
              options={Array.isArray(tables) ? tables.map(table => {
                const tableLabel = table.title || table.alias || `Table ${table.id}`;
                return {
                  value: table.id,
                  label: table.id === currentTableId ? `${tableLabel} (this table)` : tableLabel
                };
              }) : []}
              value={selectedTableId}
              onChange={(value) => {
                if (!isLinksFieldEditing) {
                  setSelectedTableId(value as string);
                  const table = Array.isArray(tables) ? tables.find(t => t.id === value) : null;
                  setSelectedTable(table);
                  // A self-link has no field in a linked table, so drop any name typed for one.
                  if (value === currentTableId) {
                    setInverseTitle('');
                  }
                }
              }}
              placeholder="Select table to link"
              searchable
              clearable
              disabled={isLinksFieldEditing}
            />
            {selectedTable && (
              <div className="mt-2 text-xs text-gray-500">
                Linking to: <span className="font-medium">{selectedTable.title || selectedTable.alias}</span>
              </div>
            )}
            {selectedType.key === 'links' && !selectedTableId && (
              <div className="mt-1 text-xs text-orange-400">
                Target table is required for relation fields
              </div>
            )}
          </div>

          {selectedTableId && !isLinksFieldEditing && isSelfLink && (
            <div className="mb-4 text-xs text-gray-500 bg-gray-50 border rounded-xl p-2">
              Linking a table to itself creates one field. Only the record you edit stores the link; the linked record is not changed.
            </div>
          )}

          {selectedTableId && !isLinksFieldEditing && !isSelfLink && (
            <div className="mb-4">
              <label htmlFor="inverseTitle" className="block text-sm font-medium text-(--color-text-tertiary) mb-2">
                Field name in linked table
              </label>
              <div className="relative">
              <input
                id="inverseTitle"
                type="text"
                maxLength={MAX_FIELD_NAME_LENGTH}
                style={{ paddingRight: 64 }}
                value={inverseTitle}
                onChange={(e) => setInverseTitle(e.target.value)}
                placeholder="Defaults to this table's name"
                className={`w-full pl-3 py-2 border bg-(--color-alpha-white) text-(--color-gray-900) rounded-xl text-sm outline-none field-component-focus ${inverseTitleError ? 'border-red-500' : 'border-gray-300'}`}
              />
              <span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] tabular-nums ${inverseTitleError ? 'text-red-500 font-semibold' : 'text-gray-500'}`}>
                {(inverseTitle || '').length}/{MAX_FIELD_NAME_LENGTH}
              </span>
              </div>
              {inverseTitleError && <div className="mt-1 text-xs text-red-500" role="alert">{inverseTitleError}</div>}
              <div className="mt-1 text-xs text-gray-500">
                The linked table gets a field that shows the records linked back to this table.
              </div>
            </div>
          )}

          {selectedTableId && (
            <div className="mb-4">
              <label htmlFor="displayColumn" className="block text-sm font-medium text-(--color-text-tertiary) mb-2">
                Display column
              </label>
              <AdvancedDropdown
                id="displayColumn"
                options={displayColumnOptions ?? []}
                value={displayColumnId}
                onChange={(value) => setDisplayColumnId(typeof value === 'string' ? value : '')}
                placeholder="Id"
                disabled={isLinkTargetLoading}
                searchable
                clearable
              />
              <div className="mt-1 text-xs text-gray-500">
                The column of {isSelfLink ? 'this table' : 'the linked table'} shown for each linked record. {isLinkTargetLoading
                  ? 'Loading fields...'
                  : 'Records with an empty value are shown as "Record <id>".'}
              </div>
            </div>
          )}

          {renderDescriptionToggle({
            showDescription,
            setShowDescription,
            description,
            setDescription,
            buttonClassName: 'flex flex-col items-center gap-2 text-primary-brand text-sm font-medium hover:text-(--color-brand-800) my-3 gap-y-2',
            wrapperClassName: 'relative',
          })}
        </>
      );
    case 'lookup': {
      // Show which table each link points to, so both directions of a self-link are distinguishable.
      const relationOptions = linkFields.map((field: Record<string, any>) => {
        const fieldLabel = field.title || field.name || field.id;
        const linkedTableId = field?.meta?.relation?.with;
        const linkedTable = Array.isArray(tables) ? tables.find((t: any) => t.id === linkedTableId) : null;
        const linkedLabel = linkedTableId === currentTableId
          ? 'this table'
          : linkedTable?.title || linkedTable?.alias;
        return {
          value: field.id,
          label: linkedLabel ? `${fieldLabel} → ${linkedLabel}` : fieldLabel
        };
      });

      const lookupColumnOptions = targetTableFields.map((field: Record<string, any>) => ({
        value: field.id,
        label: field.title || field.column_name || field.id
      }));

      return (
        <>
          <div className="flex flex-col md:flex-row gap-3">
            <div className="mb-4 w-full min-w-0">
              <label htmlFor='linkField' className="block text-sm font-medium text-(--color-text-tertiary) mb-2">
                Link Field
              </label>
              <AdvancedDropdown
                id='linkField'
                options={relationOptions}
                value={selectedRelationId}
                onChange={(value) => {
                  setHasUserModifiedLookupColumn(true);
                  setSelectedRelationId(value as string);
                }}
                placeholder="-select-"
                searchable
                clearable
              />
              {!selectedRelationId && linkFields.length === 0 && (
                <div className="mt-1 text-xs text-orange-500">
                  No link fields found in this table. Create a link field first.
                </div>
              )}
            </div>

            <div className="mb-4 w-full min-w-0">
              <label htmlFor='lookupField' className="block text-sm font-medium text-(--color-text-tertiary) mb-2">
                Lookup Field
              </label>
              <AdvancedDropdown
                id='lookupField'
                options={lookupColumnOptions}
                value={selectedLookupColumnId}
                onChange={(value) => {
                  setHasUserModifiedLookupColumn(true);
                  if (typeof value === 'string' && value) {
                    setSelectedLookupColumnId(value);
                  } else {
                    setSelectedLookupColumnId('');
                  }
                }}
                placeholder="-select-"
                disabled={!selectedRelationId || isTargetTableLoading}
                searchable
                clearable
              />
              {selectedRelationId && isTargetTableLoading && (
                <div className="mt-1 text-xs text-gray-500">Loading fields...</div>
              )}
              {selectedRelationId && !isTargetTableLoading && targetTableFields.length === 0 && (
                <div className="mt-1 text-xs text-gray-500">No fields available</div>
              )}
            </div>
          </div>

          {selectedRelationId && selectedLookupColumnId && (
            <div className="mb-4 p-3 bg-gray-50 border rounded-xl">
              <div className="text-sm text-secondary">This field will display the <span className="font-semibold">{targetTableFields.find((f: Record<string, any>) => f.id === selectedLookupColumnId)?.title || selectedLookupColumnId} </span> from the linked record via <span className="font-semibold">{linkFields.find((f: Record<string, any>) => f.id === selectedRelationId)?.title || selectedRelationId}</span>
              </div>
            </div>
          )
          }
          {
            renderDescriptionToggle({
              showDescription,
              setShowDescription,
              description,
              setDescription,
              buttonClassName: 'flex flex-col items-center gap-2 text-primary-brand text-sm font-medium hover:text-(--color-brand-800) my-3 gap-y-2',
              wrapperClassName: 'relative',
            })
          }
        </>
      );
    }
    default:
      return null;
  }
}
