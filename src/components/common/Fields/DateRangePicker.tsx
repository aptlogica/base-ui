// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useSmartPopover } from '../../../hooks/useSmartPopover';
import { buildCalendarWeeks, MONTH_LABELS } from '../../../utils/calendarUtils';
import { getTodayISO, pad2 } from '../../../utils/timeFormatUtils';

export interface DateRangeValue {
  from: string;
  to: string;
}

interface DateRangePickerProps {
  value: DateRangeValue;
  onChange: (range: DateRangeValue) => void;
  placeholder?: string;
  isBorder?: boolean;
  disabled?: boolean;
  // Stacking order of the menu; raise it when the field is inside a dialog that sits above the default (9999)
  menuZIndex?: number;
}

const WEEKDAY_LABELS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const addDaysISO = (iso: string, delta: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + delta);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};

const formatDisplay = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${MONTH_LABELS[m - 1]} ${d}, ${y}`;
};

const monthOf = (iso: string): Date => {
  const base = iso || getTodayISO();
  const [y, m] = base.split('-').map(Number);
  return new Date(y, (m || 1) - 1, 1);
};

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  placeholder = 'Select dates',
  isBorder = false,
  disabled = false,
  menuZIndex,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(value.from || '');
  const [draftTo, setDraftTo] = useState(value.to || '');
  const [leftMonth, setLeftMonth] = useState<Date>(() => monthOf(value.from));
  const triggerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const closePicker = () => setIsOpen(false);

  const { position } = useSmartPopover({
    open: isOpen,
    triggerRef: triggerRef as unknown as React.RefObject<HTMLElement>,
    panelRef: panelRef as unknown as React.RefObject<HTMLElement>,
    margin: 8,
    preferred: { horizontal: 'left', vertical: 'bottom' },
    onOutsideClick: closePicker,
  });

  // The panel is wide and lined up by its right edge with the field, so near the left of the page it could run over the
  // sidebar: it stops at the left edge of the page content (the <main> area). The field is often drawn in a portal (the
  // filter menu), outside <main>, so the area is looked up in the page, not above the field. In a dialog (split, merge)
  // it stops at the left edge of the dialog.
  const leftLimit = (): number => {
    const dialog = triggerRef.current?.closest('dialog');
    if (dialog) return dialog.getBoundingClientRect().left + 8;
    const main = document.querySelector('main');
    return main ? main.getBoundingClientRect().left + 8 : 0;
  };

  const openPicker = () => {
    if (disabled) return;
    setDraftFrom(value.from || '');
    setDraftTo(value.to || '');
    setLeftMonth(monthOf(value.from));
    setIsOpen(true);
  };

  const handleApply = () => {
    if (!draftFrom) {
      closePicker();
      return;
    }
    onChange({ from: draftFrom, to: draftTo || draftFrom });
    closePicker();
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange({ from: '', to: '' });
  };

  const handleDayClick = (iso: string) => {
    if (!draftFrom || draftTo || iso < draftFrom) {
      setDraftFrom(iso);
      setDraftTo('');
    } else {
      setDraftTo(iso);
    }
  };

  const todayISO = getTodayISO();
  const presets = useMemo(() => {
    const t = todayISO;
    return [
      { label: 'Today', from: t, to: t },
      { label: 'Yesterday', from: addDaysISO(t, -1), to: addDaysISO(t, -1) },
      { label: 'Last 7 days', from: addDaysISO(t, -6), to: t },
      { label: 'Last 15 days', from: addDaysISO(t, -14), to: t },
      { label: 'Last 30 days', from: addDaysISO(t, -29), to: t },
    ];
  }, [todayISO]);

  const applyPreset = (from: string, to: string) => {
    setDraftFrom(from);
    setDraftTo(to);
    setLeftMonth(monthOf(from));
  };

  const rightMonth = new Date(leftMonth.getFullYear(), leftMonth.getMonth() + 1, 1);
  const shiftMonths = (delta: number) => {
    setLeftMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const renderMonth = (monthDate: Date) => {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const weeks = buildCalendarWeeks(year, month, true);

    return (
      <div key={`${year}-${month}`}>
        <div className="text-center text-sm font-semibold text-primary mb-2">
          {MONTH_LABELS[month]} {year}
        </div>
        <div className="grid grid-cols-7">
          {WEEKDAY_LABELS.map(d => (
            <div key={d} className="h-6 flex items-center justify-center text-[11px] font-semibold text-gray-400">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {weeks.flat().map((day, idx) => {
            if (!day) return <div key={`blank-${year}-${month}-${idx}`} className="h-9" />;

            const effectiveTo = draftTo || draftFrom;
            const inRange = !!draftFrom && day >= draftFrom && day <= effectiveTo;
            const isEdge = day === draftFrom || day === effectiveTo;

            let chipClass = 'text-primary hover:bg-gray-100';
            if (isEdge) {
              chipClass = 'bg-[var(--color-bg-brand-primary)] text-black font-bold';
            } else if (inRange) {
              chipClass = 'bg-[var(--color-bg-brand-secondary)] text-primary';
            }

            return (
              <div key={day} className="h-9 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => handleDayClick(day)}
                  className={`w-8 h-8 rounded-full text-sm flex items-center justify-center transition-colors ${chipClass}`}
                >
                  {Number(day.split('-')[2])}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  let displayLabel = placeholder;
  if (value.from) {
    displayLabel = value.to && value.to !== value.from
      ? `${formatDisplay(value.from)} – ${formatDisplay(value.to)}`
      : formatDisplay(value.from);
  }

  return (
    <div className="relative w-full">
      <div //NOSONAR
        ref={triggerRef}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onClick={openPicker}
        onKeyDown={(e) => { if (!disabled && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPicker(); } }}
        className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-xl w-full min-w-0 ${isBorder ? 'border border-gray-200 bg-background' : ''} ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      >
        <Calendar className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
        <span className={`truncate flex-1 text-left ${value.from ? 'text-primary' : 'text-gray-400'}`}>{displayLabel}</span>
        {value.from && (
          <button
            type="button"
            aria-label="Clear date range"
            onClick={handleClear}
            className="p-0.5 rounded-full hover:bg-gray-100 flex-shrink-0"
          >
            <X className="w-3.5 h-3.5 text-gray-400" />
          </button>
        )}
      </div>

      {isOpen && createPortal(
        <div //NOSONAR - container only stops event propagation out of the portal
          ref={panelRef}
          className="fixed z-[9999] bg-background border border-gray-200 rounded-xl shadow-lg flex"
          // hidden until the hook has measured the panel itself, so it never shows at a guessed place and jumps
          style={{
            ...(position ? { top: position.top, left: Math.max(position.left, leftLimit()) } : { top: 0, left: 0, visibility: 'hidden' as const }),
            ...(menuZIndex !== undefined && { zIndex: menuZIndex }),
          }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="w-[140px] flex-none border-r border-gray-100 py-4 space-y-1">
            {presets.map(p => {
              const isActive = draftFrom === p.from && draftTo === p.to;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p.from, p.to)}
                  className={`block w-full text-left px-5 py-2 text-sm ${isActive ? 'text-[var(--color-bg-brand-primary)] font-bold' : 'text-tertiary hover:text-primary'}`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-w-0 px-6 py-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <button type="button" aria-label="Previous month" onClick={() => shiftMonths(-1)} className="p-1 rounded hover:bg-gray-100">
                <ChevronLeft className="w-4 h-4 text-gray-400" />
              </button>
              <div className="text-sm font-semibold text-primary">Select date</div>
              <button type="button" aria-label="Next month" onClick={() => shiftMonths(1)} className="p-1 rounded hover:bg-gray-100">
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </button>
            </div>

            <div className="flex gap-8">
              {renderMonth(leftMonth)}
              {renderMonth(rightMonth)}
            </div>

            <div className="flex-1" />

            <div className="flex items-center justify-between mt-5 pt-4 border-t border-gray-100">
              <div className="flex items-center gap-2">
                <input
                  value={draftFrom}
                  onChange={(e) => setDraftFrom(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-[100px] px-2 py-1.5 text-sm border border-gray-200 rounded-lg bg-background text-primary"
                />
                <span className="text-gray-400 text-sm">&ndash;</span>
                <input
                  value={draftTo}
                  onChange={(e) => setDraftTo(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-[100px] px-2 py-1.5 text-sm border border-gray-200 rounded-lg bg-background text-primary"
                />
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={closePicker} className="px-3 py-1.5 text-sm text-tertiary border border-gray-200 rounded-lg hover:bg-gray-50">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  disabled={!draftFrom}
                  className={`px-4 py-1.5 text-sm font-semibold rounded-lg ${draftFrom ? 'bg-[var(--color-bg-brand-primary)] text-black hover:bg-[var(--color-bg-brand-secondary)]' : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
