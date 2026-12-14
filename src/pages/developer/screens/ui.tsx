// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Small building blocks shared by the Developer screens, in the look of the Overview screen
import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2, X } from 'lucide-react';

export const Screen: React.FC<{ title: string; intro?: React.ReactNode; actions?: React.ReactNode; wide?: boolean; children: React.ReactNode }> = ({
  title,
  intro,
  actions,
  wide,
  children,
}) => (
  <div className={`${wide ? 'max-w-[1120px]' : 'max-w-[880px]'} mx-auto px-8 py-8 flex flex-col gap-6`}>
    <div className="flex items-start gap-4">
      <div className="flex-1 min-w-0">
        <h1 className="text-2xl font-semibold text-primary">{title}</h1>
        {intro && <p className="mt-1 text-sm text-secondary">{intro}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
    {children}
  </div>
);

export const Card: React.FC<{ title?: React.ReactNode; intro?: React.ReactNode; actions?: React.ReactNode; className?: string; children?: React.ReactNode }> = ({
  title,
  intro,
  actions,
  className = '',
  children,
}) => (
  <section className={`rounded-2xl border border-primary bg-card p-6 shadow-xs ${className}`}>
    {(title || actions) && (
      <div className="flex items-start gap-4 mb-4">
        <div className="flex-1 min-w-0">
          {title && <h2 className="text-base font-semibold text-primary">{title}</h2>}
          {intro && <p className="mt-0.5 text-sm text-secondary">{intro}</p>}
        </div>
        {actions}
      </div>
    )}
    {children}
  </section>
);

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-green-600' : 'bg-gray-300'}`}
  >
    <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
  </button>
);

/** A row with a label and hint on the left and a control on the right */
export const SettingRow: React.FC<{ label: string; hint?: React.ReactNode; children: React.ReactNode }> = ({ label, hint, children }) => (
  <div className="flex items-start gap-4 py-3 border-b last:border-b-0">
    <div className="flex-1 min-w-0">
      <div className="text-sm font-medium text-primary">{label}</div>
      {hint && <div className="mt-0.5 text-sm text-secondary">{hint}</div>}
    </div>
    <div className="shrink-0 flex items-center">{children}</div>
  </div>
);

export const Field: React.FC<{ label: string; hint?: React.ReactNode; error?: string; children: React.ReactNode }> = ({ label, hint, error, children }) => (
  <label className="flex flex-col gap-1">
    <span className="text-sm font-medium text-primary">{label}</span>
    {children}
    {error ? <span className="text-xs text-red-600">{error}</span> : hint ? <span className="text-xs text-secondary">{hint}</span> : null}
  </label>
);

export const inputClass =
  'w-full h-9 px-3 rounded-lg border bg-card text-sm text-primary focus:outline-none focus:ring-1 focus:ring-green-600 disabled:bg-gray-50 disabled:text-gray-500';
export const selectClass = `${inputClass} pr-8`;

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; busy?: boolean; icon?: React.ReactNode }
> = ({ variant = 'secondary', busy, icon, children, className = '', disabled, ...rest }) => {
  const look = {
    primary: 'bg-green-600 text-white hover:bg-green-700 border-transparent',
    secondary: 'bg-card text-gray-700 hover:bg-gray-50',
    danger: 'bg-red-600 text-white hover:bg-red-700 border-transparent',
    ghost: 'border-transparent text-green-700 hover:bg-green-50',
  }[variant];
  return (
    <button
      type="button"
      disabled={disabled || busy}
      className={`inline-flex items-center justify-center gap-1.5 px-3 h-9 rounded-lg border text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${look} ${className}`}
      {...rest}
    >
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      {children}
    </button>
  );
};

export type Tone = 'green' | 'gray' | 'amber' | 'red' | 'blue';
const TONES: Record<Tone, string> = {
  green: 'bg-green-50 text-green-700',
  gray: 'bg-gray-100 text-gray-600',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
  blue: 'bg-blue-50 text-blue-700',
};
export const Badge: React.FC<{ tone?: Tone; children: React.ReactNode }> = ({ tone = 'gray', children }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>{children}</span>
);

export const CopyButton: React.FC<{ text: string; label?: string; withText?: boolean }> = ({ text, label = 'Copy', withText }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className={`inline-flex items-center gap-1.5 rounded-lg text-gray-600 hover:bg-gray-100 ${withText ? 'px-3 h-9 border text-sm font-medium' : 'p-1.5'}`}
    >
      {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
      {withText && (copied ? 'Copied' : label)}
    </button>
  );
};

export const Modal: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  footer?: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ open, title, onClose, footer, wide, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="bg-modal-backdrop">
      <button type="button" aria-label="Close" className="absolute inset-0" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className={`bg-modal ${wide ? 'max-w-2xl!' : 'max-w-lg!'} p-0! flex flex-col relative overflow-hidden`}>
        <div className="flex items-center gap-2 px-5 py-4 border-b shrink-0">
          <span className="flex-1 text-lg font-semibold text-primary truncate">{title}</span>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto min-h-0 px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-5 py-3 border-t shrink-0">{footer}</div>}
      </div>
    </div>
  );
};

export const Empty: React.FC<{ icon?: React.ReactNode; title: string; children?: React.ReactNode }> = ({ icon, title, children }) => (
  <div className="rounded-2xl border border-dashed border-primary p-10 text-center">
    {icon && <div className="mx-auto mb-2 w-fit text-gray-400">{icon}</div>}
    <p className="text-sm font-medium text-primary">{title}</p>
    {children && <div className="mt-1 text-sm text-secondary">{children}</div>}
  </div>
);

export const Loading: React.FC = () => (
  <div className="flex items-center justify-center py-16 text-gray-400">
    <Loader2 className="w-5 h-5 animate-spin" />
  </div>
);

export const ErrorNote: React.FC<{ error: unknown; onRetry?: () => void }> = ({ error, onRetry }) => (
  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-3">
    <span className="flex-1">{(error as Error)?.message || 'Something went wrong.'}</span>
    {onRetry && (
      <button type="button" onClick={onRetry} className="font-medium underline">
        Try again
      </button>
    )}
  </div>
);

export const Tabs = <T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string }[]; value: T; onChange: (t: T) => void }) => (
  <div role="tablist" className="flex gap-1 border-b">
    {tabs.map((t) => (
      <button
        key={t.key}
        type="button"
        role="tab"
        aria-selected={value === t.key}
        onClick={() => onChange(t.key)}
        className={`px-3 py-2 -mb-px text-sm font-medium border-b-2 transition-colors ${
          value === t.key ? 'border-green-600 text-primary' : 'border-transparent text-secondary hover:text-primary'
        }`}
      >
        {t.label}
      </button>
    ))}
  </div>
);

export const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const formatDateTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

export const timeAgo = (iso?: string) => {
  if (!iso) return 'Never';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 30 * 86_400) return `${Math.floor(s / 86_400)} d ago`;
  return formatDate(iso);
};

export const roleLabel = (name: string) => (name === 'anonymous' ? 'Anonymous' : name === 'authenticated' ? 'Authenticated' : name);
