// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

/* eslint-disable sonarjs/cognitive-complexity */
import React, { useState, useRef, useEffect, useCallback, useMemo, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { DropdownTrigger } from './DropdownTrigger';
import { DropdownSearch } from './DropdownSearch';
import { DropdownOption } from './DropdownOption';
import { normalizeSelection, toggleSelection, isSelected as isSelectedValue, getDisplayValue } from './dropdownSelection';

interface AdvancedDropdownOption<T = string | number> {
  label: string;
  value: T;
  disabled?: boolean;
  icon?: React.ReactNode;
  description?: string;
  rightLabel?: string;
}

interface AdvancedDropdownProps<T = string | number> {
  readonly options: readonly AdvancedDropdownOption<T>[];
  readonly value?: T | T[];
  readonly onChange: (value: T | T[]) => void;
  readonly multiple?: boolean;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly searchable?: boolean;
  readonly clearable?: boolean;
  readonly maxHeight?: number;
  readonly className?: string;
  readonly required?: boolean;
  readonly label?: string;
  readonly id?: string;
  readonly helpText?: string;
  readonly validate?: (value: T | T[] | undefined) => string | undefined;
  readonly portal?: boolean;
  // Stacking order of a portal menu; raise it when the dropdown is inside a dialog that sits above 60
  readonly menuZIndex?: number;
  // Close the portal menu when a list that holds the trigger scrolls, so it never floats away from its field
  readonly closeOnScroll?: boolean;
  readonly isImport?: boolean;
  // Options are listed alphabetically unless this is false; then they keep the given order
  readonly sort?: boolean;
}

export function AdvancedDropdown<T extends string | number>({
  options = [],
  value,
  onChange,
  multiple = false,
  placeholder = 'Select an option...',
  disabled = false,
  loading = false,
  error: externalError,
  searchable = false,
  clearable = false,
  maxHeight = 200,
  className = '',
  required = false,
  label,
  id,
  helpText,
  validate,
  portal = false,
  menuZIndex = 60,
  closeOnScroll = false,
  isImport = false,
  sort = true,
}: AdvancedDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const [dropdownPosition, setDropdownPosition] = useState<'below' | 'above'>('below');
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties | null>(null);

  // Validation error from validate function
  const validationError = useMemo(() => {
    if (validate) {
      return validate(value);
    }
    return undefined;
  }, [validate, value]);

  // Combine external error and validation error (validation takes precedence)
  const error = validationError || externalError;

  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const optionsRef = useRef<HTMLUListElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Normalize value to always be an array for consistent handling
  const currentValues = useMemo(
    () => normalizeSelection(value, isEmptySelectionValue),
    [value]
  );

  // Filter and sort options based on search query
  const filteredOptions = Array.from( 
    searchable && searchQuery.trim() 
    ? options.filter(option =>
      option.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      option.description?.toLowerCase().includes(searchQuery.toLowerCase())
      ) : options
  ).sort((a, b) => (sort ? a.label.localeCompare(b.label) : 0));

  // Calculate dropdown position based on available space
  const calculateDropdownPosition = useCallback(() => {
    if (!triggerRef.current) return 'below';

    const triggerRect = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const dropdownHeight = Math.min(maxHeight + 60, 300); // Account for search and padding

    const spaceBelow = viewportHeight - triggerRect.bottom;
    const spaceAbove = triggerRect.top;

    // If there's not enough space below but enough above, open upward
    if (spaceBelow < dropdownHeight && spaceAbove > dropdownHeight) {
      return 'above';
    }

    return 'below';
  }, [maxHeight]);

  // Get display label (rename to avoid clashing with helper below)
  const computeDisplayLabel = useCallback((): string => {
    const labels = currentValues
      .map(val => options.find(opt => opt.value === val)?.label)
      .filter(Boolean) as string[];
    return getDisplayValue(labels, placeholder, multiple);
  }, [currentValues, options, placeholder, multiple]);

  // Get the description of the selected option (for single select only)
  const selectedDescription = useMemo((): string | undefined => {
    if (multiple || currentValues.length !== 1) return undefined;
    const selectedOption = options.find(opt => opt.value === currentValues[0]);
    return selectedOption?.description;
  }, [multiple, currentValues, options]);

  // Handle option selection
  const handleSelect = useCallback((optionValue: T) => {
    try {
      if (multiple) {
        const newValues = toggleSelection(currentValues, optionValue);
        onChange(newValues);
      } else {
        onChange(optionValue);
        setIsOpen(false);
        setSearchQuery('');
        setFocusedIndex(-1);
      }
    } catch (err) {
      console.error('Error selecting option:', err);
    }
  }, [multiple, currentValues, onChange]);

  // Check if option is selected
  const isSelected = useCallback((optionValue: T): boolean => {
    return isSelectedValue(currentValues, optionValue);
  }, [currentValues]);

  // Handle clear
  const handleClear = useCallback((e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    onChange(multiple ? [] as T[] : undefined as any);
    setSearchQuery('');
    setFocusedIndex(-1);
  }, [multiple, onChange]);

  // Handle toggle
  const handleToggle = useCallback(() => {
    if (disabled || loading) return;

    setIsOpen(prev => {
      const newOpen = !prev;
      if (newOpen) {
        // Clear search query when opening to prevent stale state and autofill issues
        setSearchQuery('');
        // Calculate position when opening
        const position = calculateDropdownPosition();
        setDropdownPosition(position);
        setFocusedIndex(-1);
        setTimeout(() => {
          if (searchable && searchRef.current) {
            // the menu is fixed in place: the browser must not scroll the page (or the dialog) to show the search box
            searchRef.current.focus({ preventScroll: true });
          }
        }, 0);
      } else {
        setSearchQuery('');
        setFocusedIndex(-1);
      }
      return newOpen;
    });
  }, [disabled, loading, searchable, calculateDropdownPosition]);

  // Handle keyboard navigation
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (disabled || loading) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setFocusedIndex(prev =>
          prev < filteredOptions.length - 1 ? prev + 1 : 0
        );
        break;

      case 'ArrowUp':
        e.preventDefault();
        setFocusedIndex(prev =>
          prev > 0 ? prev - 1 : filteredOptions.length - 1
        );
        break;

      case 'Enter':
        e.preventDefault();
        if (focusedIndex >= 0 && focusedIndex < filteredOptions.length) {
          const option = filteredOptions[focusedIndex];
          if (!option.disabled) {
            handleSelect(option.value);
          }
        }
        break;

      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        setSearchQuery('');
        setFocusedIndex(-1);
        triggerRef.current?.focus();
        break;

      case 'Tab':
        setIsOpen(false);
        setSearchQuery('');
        setFocusedIndex(-1);
        break;
    }
  }, [isOpen, focusedIndex, filteredOptions, handleSelect, handleToggle, disabled, loading]);

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const clickedInsideTrigger = Boolean(dropdownRef.current?.contains(target));
      const clickedInsideMenu = Boolean(menuRef.current?.contains(target));

      if (!clickedInsideTrigger && !clickedInsideMenu) {
        setIsOpen(false);
        setSearchQuery('');
        setFocusedIndex(-1);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Add keyboard event listeners
  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', () => {
      if (isOpen) {
        const position = calculateDropdownPosition();
        setDropdownPosition(position);
      }
    });

    window.removeEventListener('resize', () => { });
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown, isOpen, calculateDropdownPosition]);

  // Auto-scroll to focused option
  useEffect(() => {
    if (focusedIndex >= 0 && optionsRef.current) {
      const focusedElement = optionsRef.current.children[
        focusedIndex
      ] as HTMLElement;

      if (focusedElement) {
        focusedElement.scrollIntoView({
          block: 'nearest',
          behavior: 'smooth'
        });
      }
    }
  }, [focusedIndex, searchable]);

  const displayLabel = computeDisplayLabel();
  const selectedCount = getSelectedCount(value);

  const computePortalStyle = useCallback((): React.CSSProperties | null => {
    if (!triggerRef.current) return null;

    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;

    const desiredWidth = isImport ? rect.width + 70 : rect.width;
    const left = Math.max(8, Math.min(rect.left, viewportW - 8 - desiredWidth));

    // Initial top value. If opening above, we refine after the menu is measured.
    const top = dropdownPosition === 'above' ? rect.top : rect.bottom;

    return {
      position: 'fixed',
      left,
      top,
      width: desiredWidth,
      zIndex: menuZIndex,
    };
  }, [dropdownPosition, menuZIndex]);

  // Keep portal menu positioned on open/scroll/resize. A layout effect positions the menu before the
  // first paint, so it never shows at a wrong spot and then jumps.
  useLayoutEffect(() => {
    if (!portal) return;
    if (!isOpen) {
      // Forget the last position so the next open does not flash it
      setMenuStyle(null);
      return;
    }

    const update = () => {
      const base = computePortalStyle();
      if (base && dropdownPosition === 'above' && menuRef.current && triggerRef.current) {
        const menuH = menuRef.current.offsetHeight || 0;
        base.top = Math.max(8, triggerRef.current.getBoundingClientRect().top - menuH - 4);
      }
      // Skip identical positions so the frame loop below does not re-render needlessly
      setMenuStyle(prev =>
        prev && base && prev.top === base.top && prev.left === base.left && prev.width === base.width ? prev : base
      );
    };
    update();

    // A modal can still be animating (moving/scaling) when the menu opens, so the trigger's rect
    // measured above is stale. Follow the trigger on every frame while the menu is open.
    let frame = requestAnimationFrame(function track() {
      update();
      frame = requestAnimationFrame(track);
    });

    // The menu of an import dialog closes when the list it belongs to is scrolled: the list scrolls under a menu that is
    // outside it (in the page), so the menu would follow its row out of the visible part of the list and over the dialog.
    // Only the scroll of an element that holds the trigger counts. The page itself (the document) scrolling does not: the
    // browser can scroll it by itself when the menu opens (focusing its search box), and that must not close the menu.
    // A scroll inside the menu (its own options) does not close it either.
    const closeOnOutsideScroll = (event: Event) => {
      const scrolled = event.target;
      if (!(scrolled instanceof Element) || !triggerRef.current || !scrolled.contains(triggerRef.current)) return;
      setIsOpen(false);
      setSearchQuery('');
      setFocusedIndex(-1);
    };

    // Capture scroll from any ancestor scroller.
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    if (isImport || closeOnScroll) window.addEventListener('scroll', closeOnOutsideScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', closeOnOutsideScroll, true);
    };
  }, [isOpen, portal, isImport, closeOnScroll, dropdownPosition, computePortalStyle]);

  const menuNode = isOpen ? (
    <div
      ref={menuRef}
      className={`bg-background border rounded-xl shadow-lg ${portal ? '' : 'transition-all duration-200 absolute z-40 w-full'} ${dropdownPosition === 'above'
        ? portal ? '' : 'bottom-full mb-1' : portal ? '' : 'top-full mt-1'}`} //NOSONAR
      style={portal ? (menuStyle ?? undefined) : undefined}
    >
      {/* Search Input */}
      {searchable && (
        <DropdownSearch
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search options..."
          ref={searchRef}
          clearAutofillOnFocus={true}
        />
      )}

      {/* Options List */}
      <ul // NOSONAR
        ref={optionsRef}
        className="flex flex-col p-2 gap-y-1.5 max-h-48 overflow-auto"
        style={{ maxHeight: `${maxHeight}px` }}
        aria-multiselectable={multiple}
      >
        {filteredOptions.length === 0 ? (
          <li className="px-3 py-2 text-sm text-gray-500 text-center">
            {searchQuery ? 'No results found' : 'No options available'}
          </li>
        ) : (
          filteredOptions.map((option, index) => (
            <DropdownOption
              key={`${option.value}-${index}`}
              option={option}
              isSelected={isSelected(option.value)}
              isFocused={index === focusedIndex}
              multiple={multiple}
              onClick={() => !option.disabled && handleSelect(option.value)}
            />
          ))
        )}
      </ul>
    </div>
  ) : null;

  return (
    <div className={`relative w-full min-w-0 max-w-full ${className}`} ref={dropdownRef}>
      {/* Label with Help Text */}
      {label && (
        <div className="mb-2">
          <label
            htmlFor={id}
            className={`flex items-center gap-1.5 text-sm font-medium ${error ? 'text-red-700' : 'text-gray-700'
              }`}
          >
            {label}
            {required && <span className="field-component-required">*</span>}
            {helpText && (
              <div className="group relative">
                <Info className="w-4 h-4 text-gray-400 hover:text-gray-600 cursor-help" />
                <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-50 px-2 py-1.5 text-xs text-primary bg-card rounded shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity w-[250px]">
                  {helpText}
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-full w-0 h-0 border-l-4 border-r-4 border-b-4 border-transparent border-b-[.border-primary]"></div>
                </div>
              </div>
            )}
          </label>
        </div>
      )}

      {/* Trigger Button */}
      <DropdownTrigger
        displayLabel={displayLabel}
        isPlaceholder={!currentValues.some((val) => options.some((opt) => opt.value === val))}
        description={selectedDescription}
        isOpen={isOpen}
        disabled={disabled}
        loading={loading}
        clearable={clearable && selectedCount > 0}
        multiple={multiple}
        selectedCount={selectedCount}
        error={error}
        onToggle={handleToggle}
        onClear={handleClear}
        ref={triggerRef}
      />

      {/* Dropdown Menu */}
      {(() => {
        if (portal) {
          return menuNode ? createPortal(menuNode, document.body) : null;
        }
        return menuNode;
      })()}

      {/* Help Text (shown when no error) */}
      {!error && helpText && !label && (
        <p className="mt-1 text-xs text-gray-500 flex items-center gap-1">
          <Info className="w-3 h-3" />
          {helpText}
        </p>
      )}

      {/* Error Message */}
      {error && (
        <p className="mt-1 text-sm text-red-600 flex items-center gap-1" role="alert">
          <Info className="w-4 h-4" />
          {error}
        </p>
      )}
    </div>
  );
}

// Helper functions
function isEmptySelectionValue<T>(value: T | undefined | null): boolean {
  return value === undefined || value === null || value === '';
}

function getSelectedCount<T>(value: T | T[] | undefined | null): number {
  let normalizedValue: T[];
  if (value === undefined || value === null) {
    normalizedValue = [];
  } else if (Array.isArray(value)) {
    normalizedValue = value;
  } else {
    normalizedValue = [value];
  }
  return normalizedValue.filter(item => !isEmptySelectionValue(item)).length;
}

export default AdvancedDropdown;
