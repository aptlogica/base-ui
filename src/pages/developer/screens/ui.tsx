// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Small building blocks shared by the Developer screens, in the look of the Overview screen
import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Code2, Copy, Loader2, X } from 'lucide-react';

// fill: on a wide popup the screen is as high as the popup and its lists scroll, not the page
export const Screen: React.FC<{ title: string; intro?: React.ReactNode; actions?: React.ReactNode; fill?: boolean; children: React.ReactNode }> = ({
  title,
  intro,
  actions,
  fill,
  children,
}) => (
  <div className={`px-6 lg:px-10 pt-8 flex flex-col gap-5 ${fill ? 'pb-6 lg:h-full lg:min-h-[56rem]' : 'pb-10'}`}>
    <div className="flex items-center gap-6 mb-1 shrink-0">
      <div className="flex-1 min-w-0">
        <h1 className="text-2xl font-semibold text-primary">{title}</h1>
        {intro && <p className="mt-1 text-sm text-secondary">{intro}</p>}
      </div>
      {actions && <div className="flex items-center gap-3 shrink-0">{actions}</div>}
    </div>
    {children}
  </div>
);

// rows: the card starts with setting rows, which bring their own space above
export const Card: React.FC<{ title?: React.ReactNode; intro?: React.ReactNode; actions?: React.ReactNode; rows?: boolean; className?: string; children?: React.ReactNode }> = ({
  title,
  intro,
  actions,
  rows,
  className = '',
  children,
}) => (
  <section className={`rounded-xl border border-primary bg-card p-6 shadow-xs ${className}`}>
    {(title || actions) && (
      <div className={`flex items-center gap-6 ${rows ? 'mb-1.5' : 'mb-4'}`}>
        <div className="flex-1 min-w-0">
          {title && <h2 className="text-[14px] font-semibold text-primary">{title}</h2>}
          {intro && <p className="mt-1 text-sm text-secondary">{intro}</p>}
        </div>
        {actions}
      </div>
    )}
    {children}
  </section>
);

/** Two columns of cards that end at the same height; one column on a narrow popup */
export const Columns: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">{children}</div>;

/** Two settings side by side, lined up with the cards of Columns */
export const SettingPair: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-y-4 gap-x-17">{children}</div>
);

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-brand-600' : 'bg-gray-300'}`}
  >
    <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
  </button>
);

/** A row with a label and hint on the left and a control on the right; bare: on its own, with no line or space around it */
export const SettingRow: React.FC<{ label: string; hint?: React.ReactNode; bare?: boolean; children: React.ReactNode }> = ({ label, hint, bare, children }) => (
  <div className={`flex items-center gap-6 ${bare ? '' : 'py-3.5 border-b last:border-b-0 last:pb-0'}`}>
    <div className="flex-1 min-w-0">
      <div className="text-sm font-medium text-primary">{label}</div>
      {hint && <div className="mt-0.5 text-xs leading-snug text-secondary">{hint}</div>}
    </div>
    <div className="shrink-0 flex items-center">{children}</div>
  </div>
);

/** A label ending in " *" is a required field */
export const Field: React.FC<{ label: string; hint?: React.ReactNode; error?: string; children: React.ReactNode }> = ({ label, hint, error, children }) => (
  <label className="flex flex-col gap-1.5">
    <span className="text-sm font-medium text-primary">
      {label.endsWith(' *') ? (
        <>
          {label.slice(0, -1)}
          <span className="text-green-700">*</span>
        </>
      ) : (
        label
      )}
    </span>
    {children}
    {error ? <span className="text-xs text-red-600">{error}</span> : hint ? <span className="text-xs text-secondary">{hint}</span> : null}
  </label>
);

export const inputClass =
  'w-full h-10 px-3 rounded-lg border border-gray-300 bg-card text-sm text-primary focus:outline-none focus:border-brand-600 focus:ring-1 focus:ring-brand-600 disabled:bg-gray-50 disabled:text-gray-500';
export const selectClass = `${inputClass} pr-8`;
export const checkboxClass = 'checkbox-primary-brand shrink-0 disabled:opacity-60 disabled:cursor-not-allowed';
export const radioClass = 'radio-primary-brand shrink-0';

// Tables: text lines up with the card's heading, or with its 24px inset in a card without padding (bleed)
const TABLE =
  'w-full text-sm [&_th]:py-2.5 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-gray-500 [&_th]:whitespace-nowrap [&_td]:border-t [&_td]:py-3 [&_th.text-right]:text-right';
export const tableClass = `${TABLE} [&_th]:px-2 [&_td]:px-2 [&_th:first-child]:pl-0 [&_td:first-child]:pl-0 [&_th:last-child]:pr-0 [&_td:last-child]:pr-0`;
export const bleedTableClass = `${TABLE} [&_thead]:bg-gray-50 [&_th]:px-3 [&_td]:px-3 [&_th:first-child]:pl-6 [&_td:first-child]:pl-6 [&_th:last-child]:pr-6 [&_td:last-child]:pr-6`;

/** A list that scrolls inside a screen: a scrollbar that is easier to see than the app's 2px one */
export const scrollbarClass =
  '[scrollbar-width:auto] [scrollbar-color:auto] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb:hover]:bg-gray-400';
export const iconButtonClass = 'w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 disabled:opacity-40';
export const linkClass = 'text-sm font-medium text-green-700 hover:text-green-800';

const BUTTON_LOOK = {
  primary: 'px-4 btn-primary',
  secondary: 'px-4 border border-gray-300 bg-card text-primary hover:bg-gray-50',
  danger: 'px-4 bg-red-600 text-white hover:bg-red-700',
  ghost: 'px-3 text-green-700 hover:bg-brand-600/10',
};
/** The look of Button, also for links */
export const buttonClass = (variant: keyof typeof BUTTON_LOOK = 'secondary') =>
  `inline-flex items-center justify-center gap-2 h-10 shrink-0 rounded-xl text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${BUTTON_LOOK[variant]}`;

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON_LOOK; busy?: boolean; icon?: React.ReactNode }
> = ({ variant = 'secondary', busy, icon, children, className = '', disabled, ...rest }) => (
  <button type="button" disabled={disabled || busy} className={`${buttonClass(variant)} ${className}`} {...rest}>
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
  <div className="sticky bottom-4 z-10 flex items-center gap-3 rounded-xl border bg-card pl-6 pr-4 py-3 shadow-lg">
    <span className="flex-1 text-sm text-primary">{text}</span>
    <Button onClick={onDiscard}>Discard</Button>
    <Button variant="primary" busy={busy} onClick={onSave}>
      {saveLabel}
    </Button>
  </div>
);

const NOTES = {
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  blue: 'border-blue-200 bg-blue-50 text-blue-800',
};
export const Note: React.FC<{ tone?: keyof typeof NOTES; icon?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }> = ({
  tone = 'amber',
  icon = <AlertTriangle className="w-4 h-4 shrink-0" />,
  action,
  children,
}) => (
  <div role="note" className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${NOTES[tone]}`}>
    {icon}
    <span className="flex-1 min-w-0">{children}</span>
    {action}
  </div>
);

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
      disabled ? 'opacity-60 cursor-not-allowed' : `cursor-pointer ${checked ? 'border-brand-600 bg-brand-600/8' : 'hover:bg-gray-50'}`
    }`}
  >
    <input type="radio" name={name} className={radioClass} checked={checked} disabled={disabled} onChange={onSelect} />
    <span>
      <span className="block text-sm font-medium text-primary">{label}</span>
      <span className="block mt-0.5 text-xs leading-snug text-secondary">{hint}</span>
    </span>
  </label>
);

export type Tone = 'green' | 'gray' | 'amber' | 'red' | 'blue';
const TONES: Record<Tone, string> = {
  green: 'bg-brand-50 text-green-700 ring-brand-300',
  gray: 'bg-gray-100 text-gray-600 ring-gray-200',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
};
export const Badge: React.FC<{ tone?: Tone; children: React.ReactNode }> = ({ tone = 'gray', children }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${TONES[tone]}`}>{children}</span>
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
      className={`shrink-0 ${withText ? 'inline-flex items-center gap-2 px-4 h-10 rounded-xl border border-gray-300 bg-card text-sm font-medium text-primary hover:bg-gray-50' : iconButtonClass} ${className}`}
    >
      {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
      {withText && (copied ? 'Copied' : label)}
    </button>
  );
};

const MODAL_WIDTH = { sm: 'max-w-[30rem]!', md: 'max-w-[37.5rem]!', lg: 'max-w-[45rem]!' };

// The app's dialog (EditItemModal): icon in a brand circle, title and subtitle, 44px fields, buttons at the bottom right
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
    <div className="bg-modal-backdrop">
      <button type="button" aria-label="Close" className="absolute inset-0" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className={`bg-modal ${MODAL_WIDTH[size]} p-0! flex flex-col relative overflow-hidden`}>
        <div className="flex items-center gap-3.5 px-6 py-5 border-b shrink-0">
          <span
            className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center [&_svg]:w-5 [&_svg]:h-5 ${
              danger ? 'bg-red-100 text-red-600' : 'bg-(--color-bg-brand-primary) text-green-600'
            }`}
          >
            {icon ?? (danger ? <AlertTriangle /> : <Code2 />)}
          </span>
          <div className="flex-1 min-w-0">
            <div className="text-[15px] font-semibold text-primary truncate">{title}</div>
            {subtitle && <div className="text-sm text-secondary">{subtitle}</div>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className={`${iconButtonClass} -mr-2`}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto min-h-0 p-6 [&_input.w-full]:h-11 [&_select.w-full]:h-11">{children}</div>
        {footer && <div className="flex justify-end gap-3 px-6 py-4 border-t shrink-0">{footer}</div>}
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
        <Button className="flex-1 h-11!" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" className="flex-1 h-11!" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </>
    }
  >
    <p className="text-sm leading-relaxed text-secondary">{message}</p>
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
        className={`px-3.5 py-2.5 -mb-px text-sm font-medium border-b-2 transition-colors ${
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
