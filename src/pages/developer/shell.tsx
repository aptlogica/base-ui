// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// The popup around the Developer screens, shared by the workspace's and a base's Developer
import React from 'react';
import { Code2, Lock, X } from 'lucide-react';
import { focusClass } from './screens/ui';

/** Fills the window but for a 12px edge; dialogs of a screen cover it (.developer-popup, see Modal) */
export const popupClass =
  'developer-popup relative flex flex-col w-full max-w-[1346px] h-full min-w-0 bg-card border rounded-xl shadow-2xl overflow-hidden outline-none';

/** onClose is left out where the content has its own Close button */
export const PopupHeader: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode; onClose?: () => void; children?: React.ReactNode }> = ({
  title,
  subtitle,
  actions,
  onClose,
  children,
}) => (
  <header className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 p-4 border-b shrink-0">
    <span className="w-10 h-10 shrink-0 rounded-full bg-(--color-bg-brand-primary) flex items-center justify-center">
      <Code2 className="w-5 h-5 text-green-600" />
    </span>
    <div className="min-w-0">
      <h1 id="developer-title" className="text-sm font-semibold text-primary truncate">
        {title}
      </h1>
      {subtitle && <p className="text-sm text-secondary truncate">{subtitle}</p>}
    </div>
    {children}
    <span className="flex-1" />
    {actions}
    {onClose && (
      <button
        type="button"
        onClick={onClose}
        className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 transition-colors ${focusClass}`}
        aria-label="Close"
      >
        <X className="w-5 h-5" />
      </button>
    )}
  </header>
);

export const Nav: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <nav className="flex-[1_0_220px] flex flex-col gap-3 p-2 border-r bg-gray-50 overflow-y-auto" aria-label="Developer sections">
    {children}
  </nav>
);

export const NavGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="flex flex-col gap-0.5">
    <div className="px-3 py-1 text-sm font-semibold uppercase tracking-[.04em] text-gray-600">{title}</div>
    {children}
  </div>
);

export const NavButton: React.FC<{
  active?: boolean;
  disabled?: boolean;
  title?: string;
  /** The item's icon, or its own mark (a base's status dot) */
  icon: React.ElementType | React.ReactElement;
  label: string;
  onClick: () => void;
}> = ({ active, disabled, title, icon, label, onClick }) => {
  const Icon = icon as React.ElementType;
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative w-full flex items-center px-3 rounded-xl text-sm text-left transition-colors ${focusClass} ${
        disabled
          ? 'gap-2.5 py-[7px] text-gray-500 cursor-not-allowed'
          : `gap-2 py-2 ${active ? 'bg-card shadow-xs font-medium text-primary' : 'text-secondary hover:bg-gray-100'}`
      }`}
    >
      {active && <span className="absolute left-0 top-2 w-1 h-6 rounded-full bg-green-600" />}
      {React.isValidElement(icon) ? icon : <Icon className={`w-4 h-4 shrink-0 ${disabled ? 'text-gray-400' : 'text-gray-600'}`} />}
      <span className="flex-1 truncate">{label}</span>
      {disabled && <Lock className="w-[11px] h-[11px] shrink-0 text-gray-500" />}
    </button>
  );
};

export const StatusPill: React.FC<{ on: boolean; label: string; dot?: boolean }> = ({ on, label, dot = true }) => (
  <span
    className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
      on ? 'rounded-xl px-3 py-1 bg-green-100 text-green-700' : 'rounded-lg px-2 py-0.5 border bg-gray-100 text-secondary'
    }`}
  >
    {dot && <span className={`w-1.5 h-1.5 rounded-full ${on ? 'bg-green-500' : 'bg-gray-500'}`} />}
    {label}
  </span>
);
