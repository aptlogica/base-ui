// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Small building blocks shared by the Developer screens, in the look of the Overview screen
import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check as CheckIcon, Code2, Copy, Loader2, X } from 'lucide-react';

export const Screen: React.FC<{ title: string; intro?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }> = ({
  title,
  intro,
  actions,
  children,
}) => (
  <div className="px-[clamp(12px,2vw,18px)] pt-8 pb-10 flex flex-col gap-5 min-w-0">
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 shrink-0">
      <div className="flex-[1_1_240px] min-w-0">
        <h1 className="text-2xl [font-optical-sizing:none] font-semibold text-primary">{title}</h1>
        {intro && <p className="mt-1 max-w-[615px] text-sm text-secondary">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
    {children}
  </div>
);

// rows: the card holds setting rows, which bring their own space
export const Card: React.FC<{ title?: React.ReactNode; intro?: React.ReactNode; actions?: React.ReactNode; rows?: boolean; className?: string; children?: React.ReactNode }> = ({
  title,
  intro,
  actions,
  rows,
  className = '',
  children,
}) => (
  <section className={`flex flex-col gap-4 min-w-0 rounded-xl border bg-card p-6 ${className}`}>
    {(title || actions) && <CardHead title={title} intro={intro} actions={actions} />}
    {rows ? <div className="flex flex-col">{children}</div> : children}
  </section>
);

export const CardHead: React.FC<{ title?: React.ReactNode; intro?: React.ReactNode; actions?: React.ReactNode; className?: string }> = ({ title, intro, actions, className = '' }) => (
  <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${className}`}>
    <div className="flex-[1_1_165px] min-w-0 flex flex-col gap-1">
      {title && <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-primary">{title}</h2>}
      {intro && <p className="text-sm text-secondary">{intro}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-3 min-w-0">{actions}</div>}
  </div>
);

/** Two columns of cards that end at the same height; one column on a narrow popup */
export const Columns: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <div className={`grid grid-cols-1 lg:grid-cols-2 gap-5 ${className}`}>{children}</div>
);

/** Two settings side by side, lined up with the cards of Columns */
export const SettingPair: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-10">{children}</div>
);

/** The outline of a control that has the keyboard focus */
export const focusClass = 'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-700';

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`shrink-0 w-11 h-8 px-1 py-1.5 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed ${focusClass}`}
  >
    <span className={`flex w-9 h-5 p-0.5 rounded-full transition-colors ${checked ? 'bg-brand-600' : 'bg-gray-200'}`}>
      <span className={`w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-4' : ''}`} />
    </span>
  </button>
);

/** A row with a label and hint on the left and a control on the right; bare: on its own, with no line or space around it */
export const SettingRow: React.FC<{ label: string; hint?: React.ReactNode; bare?: boolean; children: React.ReactNode }> = ({ label, hint, bare, children }) => (
  <div className={`flex items-center gap-6 ${bare ? '' : 'py-[10px] border-t'}`}>
    <div className="flex-1 min-w-0">
      <div className="text-sm font-medium text-primary">{label}</div>
      {hint && <div className="mt-0.5 text-xs text-gray-600">{hint}</div>}
    </div>
    <div className="shrink-0 flex items-center gap-2">{children}</div>
  </div>
);

/** A label ending in " *" is a required field */
export const Field: React.FC<{ label: string; hint?: React.ReactNode; error?: string; children: React.ReactNode }> = ({ label, hint, error, children }) => (
  <label className="flex flex-col gap-1.5 min-w-0">
    <span className="text-sm font-medium text-primary">{label}</span>
    {children}
    {error ? <span className="text-xs text-red-600">{error}</span> : hint ? <span className="text-xs text-gray-600">{hint}</span> : null}
  </label>
);

export const inputClass =
  'w-full h-10 px-3 rounded-lg border bg-card text-sm text-primary placeholder:text-gray-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-700 disabled:bg-gray-50 disabled:text-gray-500';
export const selectClass = `${inputClass} pr-2!`;
export const checkboxClass = 'checkbox-primary-brand bg-[length:10px_10px]! shrink-0 disabled:opacity-60 disabled:cursor-not-allowed';
export const radioClass = 'radio-primary-brand shrink-0';

// Tables: text lines up with the card's heading, or has a 12px inset in a card without padding (bleed)
const TABLE =
  'w-full text-sm text-left [&_th]:py-3 [&_th]:font-semibold [&_th]:text-secondary [&_th]:whitespace-nowrap [&_td]:border-t [&_td]:py-3 [&_td]:text-secondary [&_td:first-child]:text-primary [&_th.text-right]:text-right';
export const tableClass = `${TABLE} [&_th]:pr-2 [&_td]:pr-2`;
export const bleedTableClass = `${TABLE} [&_th]:bg-gray-50 [&_th]:px-4 [&_td]:px-4`;
/** The card around a bleed table */
export const tableCardClass = 'rounded-xl border bg-card shadow-xs overflow-hidden';

/** A small heading inside a card or panel */
export const capsClass = 'text-sm font-semibold uppercase tracking-[.03em] text-gray-600';
/** A checkbox with its text; the box lines up with the first line */
export const Check: React.FC<{ checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean; hint?: React.ReactNode; label?: string; children?: React.ReactNode }> = ({
  checked,
  onChange,
  disabled,
  hint,
  label,
  children,
}) => (
  <label className={`flex items-start gap-2.5 min-h-6 text-sm text-primary ${disabled ? '' : 'cursor-pointer'}`}>
    <input type="checkbox" aria-label={label} className={`${checkboxClass} mt-0.5`} checked={checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} />
    {children && (
      <span className="min-w-0">
        {hint ? <span className="font-medium">{children}</span> : children}
        {hint && <span className="block text-gray-600">{hint}</span>}
      </span>
    )}
  </label>
);

/** Labels with their values, one on each line */
export const Details: React.FC<{ rows: [string, React.ReactNode][] }> = ({ rows }) => (
  <dl className="flex flex-col gap-2 text-sm">
    {rows.map(([label, value]) => (
      <div key={label} className="flex gap-4">
        <dt className="w-27.5 shrink-0 text-secondary">{label}</dt>
        <dd className="min-w-0 wrap-anywhere text-primary">{value}</dd>
      </div>
    ))}
  </dl>
);

/** JSON or code on a dark ground, in both themes */
export const CodeBlock: React.FC<{ children: string }> = ({ children }) => (
  <pre className="max-h-[300px] overflow-auto rounded-xl bg-[#181D27] py-4 pl-5 pr-13 font-mono text-xs text-[#EDEDED]">{children}</pre>
);

/** A list that scrolls inside a screen: a scrollbar that is easier to see than the app's 2px one */
export const scrollbarClass =
  '[scrollbar-width:auto] [scrollbar-color:auto] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb:hover]:bg-gray-400';
export const iconButtonClass = 'w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-brand-700';
export const linkClass = 'text-sm font-medium text-green-700 hover:text-green-800';

const BUTTON_LOOK = {
  primary: 'btn-primary [&>svg]:text-[#0A0D12]',
  secondary: 'border bg-card text-secondary hover:bg-gray-50 [&>svg]:text-gray-600',
  /** Takes something away, but asks first */
  remove: 'border bg-card text-red-600 hover:bg-red-50',
  danger: 'bg-red-600 text-white font-semibold! hover:bg-red-700',
  ghost: 'border border-transparent text-green-700 hover:bg-brand-600/10',
};
const BUTTON_OFF = 'border! border-gray-200! bg-gray-100! text-gray-500! shadow-none! [&>svg]:text-gray-500!';
/** The look of Button, also for links */
export const buttonClass = (variant: keyof typeof BUTTON_LOOK = 'secondary') =>
  `inline-flex items-center justify-center gap-2 min-h-10 px-4 shrink-0 rounded-xl text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed ${focusClass} ${BUTTON_LOOK[variant]}`;

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON_LOOK; busy?: boolean; icon?: React.ReactNode }
> = ({ variant = 'secondary', busy, icon, children, className = '', disabled, ...rest }) => (
  <button
    type="button"
    disabled={disabled || busy}
    className={`${buttonClass(variant)} ${busy ? 'opacity-60' : disabled ? (variant === 'ghost' ? 'opacity-50' : BUTTON_OFF) : ''} ${className}`}
    {...rest}
  >
    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
    {children}
  </button>
);

/** Shown at the bottom of a screen while it has unsaved changes */
export const SaveBar: React.FC<{ text: React.ReactNode; saveLabel?: string; busy?: boolean; onSave: () => void; onDiscard: () => void }> = ({
  text,
  saveLabel = 'Save changes',
  busy,
  onSave,
  onDiscard,
}) => (
  <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-card pl-6 pr-4 py-3 shadow-[0_8px_20px_rgba(10,13,18,.14)]">
    <span className="flex-[1_1_195px] text-sm text-primary">{text}</span>
    <Button onClick={onDiscard}>Discard</Button>
    <Button variant="primary" busy={busy} onClick={onSave}>
      {saveLabel}
    </Button>
  </div>
);

const NOTES = {
  amber: 'border-warning-300 bg-warning-50 text-warning-700 [&>svg]:text-warning-800',
  blue: 'border-blue-200 bg-blue-50 text-blue-800',
  red: 'border-error-200 bg-error-50 text-error-800',
};
export const Note: React.FC<{ tone?: keyof typeof NOTES; icon?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }> = ({
  tone = 'amber',
  icon = <AlertTriangle className="w-4 h-4 shrink-0" />,
  action,
  children,
}) => (
  <div role="note" className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-sm ${NOTES[tone]}`}>
    {icon}
    <span className="flex-[1_1_180px] min-w-0">{children}</span>
    {action}
  </div>
);

/** The light green of something chosen or on */
export const tintClass = 'bg-brand-50 theme-dark:bg-brand-600/8';
const CHOSEN = `border-brand-700 ${tintClass}`;

/** A radio button as a card, for a choice between two things that need a word of explanation */
export const ChoiceCard: React.FC<{ name: string; label: string; hint: string; checked: boolean; disabled?: boolean; onSelect: () => void }> = ({
  name,
  label,
  hint,
  checked,
  disabled,
  onSelect,
}) => (
  <label
    className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors ${
      disabled ? 'opacity-60 cursor-not-allowed' : `cursor-pointer ${checked ? CHOSEN : 'bg-card hover:bg-gray-50'}`
    }`}
  >
    <input type="radio" name={name} className={`${radioClass} mt-0.5`} checked={checked} disabled={disabled} onChange={onSelect} />
    <span>
      <span className="block text-sm font-medium text-primary">{label}</span>
      <span className="block mt-0.5 text-xs text-gray-600">{hint}</span>
    </span>
  </label>
);

export type Tone = 'green' | 'gray' | 'amber' | 'red' | 'blue';
const TONES: Record<Tone, string> = {
  green: 'rounded-xl px-3 py-1 bg-green-100 text-green-700',
  gray: 'rounded-lg px-2 py-0.5 border bg-gray-100 text-secondary',
  amber: 'rounded-xl px-3 py-1 bg-orange-100 text-orange-700',
  red: 'rounded-xl px-3 py-1 bg-red-100 text-red-700',
  blue: 'rounded-xl px-3 py-1 bg-blue-100 text-blue-700',
};
export const Badge: React.FC<{ tone?: Tone; children: React.ReactNode }> = ({ tone = 'gray', children }) => (
  <span className={`inline-flex items-center text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>{children}</span>
);

export const CopyButton: React.FC<{ text: string; label?: string; withText?: boolean; className?: string }> = ({ text, label = 'Copy', withText, className = '' }) => {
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
      className={`shrink-0 ${withText ? buttonClass() : iconButtonClass} ${className}`}
    >
      {copied ? <CheckIcon className="w-4 h-4 text-green-600" /> : <Copy className={`w-4 h-4 ${withText ? 'text-gray-500!' : ''}`} />}
      {withText && (copied ? 'Copied' : label)}
    </button>
  );
};

const MODAL_WIDTH = { sm: 'max-w-[338px]!', md: 'max-w-[506px]!' };

// Icon in a brand circle (a bare red triangle for danger), title and subtitle, 33px fields, buttons at the bottom right.
// It covers the Developer popup it is opened in, or the window on another page.
export const Modal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  danger?: boolean;
  onClose: () => void;
  footer?: React.ReactNode;
  size?: keyof typeof MODAL_WIDTH;
  children: React.ReactNode;
}> = ({ open, title, subtitle, icon, danger, onClose, footer, size = 'md', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="bg-modal-backdrop in-[.developer-popup]:absolute! items-start! px-4! py-18!">
      <button type="button" aria-label="Close" className="absolute inset-0" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className={`bg-modal ${MODAL_WIDTH[size]} mx-0! p-0! max-h-full! flex flex-col relative overflow-hidden`}>
        <div className="flex items-center gap-3.5 p-4 border-b shrink-0">
          {danger ? (
            <AlertTriangle className="w-5 h-5 min-w-[20px] min-h-[20px] shrink-0 text-red-600" />
          ) : (
            <span className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-(--color-bg-brand-primary) text-green-600 [&_svg]:w-5 [&_svg]:h-5">{icon ?? <Code2 />}</span>
          )}
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-primary">{title}</h2>
            {subtitle && <div className="text-sm text-secondary">{subtitle}</div>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className={iconButtonClass}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto min-h-0 p-4 flex flex-col gap-4 [&_input.w-full]:h-11 [&_select.w-full]:h-11">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-3 p-4 border-t shrink-0">{footer}</div>}
      </div>
    </div>
  );
};

export const ConfirmModal: React.FC<{ isOpen: boolean; title: string; message: string; confirmLabel: string; onClose: () => void; onConfirm: () => void }> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  onClose,
  onConfirm,
}) => (
  <Modal
    open={isOpen}
    size="sm"
    danger
    title={title}
    onClose={onClose}
    footer={
      <>
        <Button className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" className="flex-1" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </>
    }
  >
    <p className="text-sm text-secondary">{message}</p>
  </Modal>
);

export const Empty: React.FC<{ icon?: React.ReactNode; title: string; children?: React.ReactNode }> = ({ icon, title, children }) => (
  <div className="rounded-xl border border-dashed border-gray-300 p-7 text-center">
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
  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-3">
    <span className="flex-1">{(error as Error)?.message || 'Something went wrong.'}</span>
    {onRetry && (
      <button type="button" onClick={onRetry} className="font-medium underline">
        Try again
      </button>
    )}
  </div>
);

export const Tabs = <T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string }[]; value: T; onChange: (t: T) => void }) => (
  <div role="tablist" className="flex flex-wrap gap-6 border-b">
    {tabs.map((t) => (
      <button
        key={t.key}
        type="button"
        role="tab"
        aria-selected={value === t.key}
        onClick={() => onChange(t.key)}
        className={`px-1 py-3 -mb-px text-sm font-medium border-b-2 transition-colors ${focusClass} ${
          value === t.key ? 'border-green-500 text-green-600' : 'border-transparent text-gray-500 hover:text-primary'
        }`}
      >
        {t.label}
      </button>
    ))}
  </div>
);

/** 28 Dec 2026 */
export const formatDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** 30 Dec 2026, 10:14 */
export const formatDateMinute = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

/** 30 Dec, 11:42:10 */
export const formatDateTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';

const ago = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
export const timeAgo = (iso?: string) => {
  if (!iso) return 'Never';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return ago(Math.floor(s / 60), 'minute');
  if (s < 86_400) return ago(Math.floor(s / 3600), 'hour');
  if (s < 2 * 86_400) return 'Yesterday';
  if (s < 30 * 86_400) return ago(Math.floor(s / 86_400), 'day');
  return formatDate(iso);
};

export const roleLabel = (name: string) => (name === 'anonymous' ? 'Anonymous' : name === 'authenticated' ? 'Authenticated' : name);
