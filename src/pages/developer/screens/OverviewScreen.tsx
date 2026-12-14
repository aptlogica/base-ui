// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Copy, AlertTriangle, RefreshCw, Loader2, Power, XCircle, Circle } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import DeleteConfirmModal from '../../../components/modals/DeleteConfirmModal';
import { useDisableAppAuth, useEnableAppAuth, useSyncAppAuth } from '../../../hooks/useDeveloper';
import type { AppAuthStatus, ChecklistItem, ChecklistKey } from '../../../types/developer';

interface Props {
  baseId: string;
  workspaceId?: string;
  status: AppAuthStatus;
}

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || window.location.origin;

// Title and link of each checklist step; the server sends done, pending and the detail text
const STEPS: Record<ChecklistKey, { title: string; screen?: string; cta?: string }> = {
  api_on: { title: 'API on', screen: 'keys', cta: 'View keys' },
  keys_made: { title: 'Keys made', screen: 'keys', cta: 'Manage keys' },
  rules_set: { title: 'Access rules set', screen: 'rules', cta: 'Set rules' },
  grants_in_step: { title: 'Rules in step with the login service' },
  login_settings_saved: { title: 'Login settings saved', screen: 'login', cta: 'Edit' },
};

const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

// Developer › Overview: turn the base API on with app login, then follow the setup checklist
const OverviewScreen: React.FC<Props> = ({ baseId, status }) => {
  const enable = useEnableAppAuth(baseId);
  const disable = useDisableAppAuth(baseId);
  const sync = useSyncAppAuth(baseId);
  const toast = useToast();
  const [confirmOff, setConfirmOff] = useState(false);

  const turnOn = () =>
    enable.mutate(undefined, {
      onSuccess: () => toast.success(`The API is on for ${status.base_title}`),
      // A refused step also shows the failed card; a request that never reached the login service
      // (e.g. not configured) leaves the state off, so the toast is the only message
      onError: (e) => toast.error((e as Error).message),
    });
  const turnOff = () => {
    setConfirmOff(false);
    disable.mutate(undefined, {
      onSuccess: () => toast.success(`The API is off for ${status.base_title}`),
      onError: (e) => toast.error((e as Error).message),
    });
  };
  const syncNow = () =>
    sync.mutate(undefined, {
      onSuccess: (s) =>
        s.grants.state === 'in_step'
          ? toast.success('Access rules are in step')
          : toast.warning('Some access rules are still waiting to sync'),
      onError: (e) => toast.error((e as Error).message),
    });

  const state = enable.isPending ? 'enabling' : status.state;

  return (
    <div className="max-w-[880px] mx-auto px-8 py-8 flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-primary">Overview</h1>
        <p className="mt-1 text-sm text-secondary">
          Developer tools for the {status.base_title} base: its API, app login and access rules.
        </p>
      </div>

      {state === 'off' && <TurnOnCard status={status} onTurnOn={turnOn} />}
      {state === 'enabling' && <TurningOnCard status={status} />}
      {state === 'failed' && (
        <FailedCard
          message={(enable.error as Error | null)?.message || status.last_error || 'Something went wrong.'}
          baseTitle={status.base_title}
          onRetry={turnOn}
        />
      )}
      {state === 'on' && (
        <>
          <ApiCard status={status} onTurnOff={() => setConfirmOff(true)} turningOff={disable.isPending} />
          <Checklist items={status.checklist} onSync={syncNow} syncing={sync.isPending} />
          {status.warnings.length > 0 && <Warnings status={status} onSync={syncNow} syncing={sync.isPending} />}
          <ConnectCard status={status} />
        </>
      )}

      <DeleteConfirmModal
        isOpen={confirmOff}
        title={`Turn off the API for ${status.base_title}?`}
        message="Your apps stop working with this base until you turn it on again. Keys, roles, rules and app users are kept."
        confirmLabel="Turn off API"
        onClose={() => setConfirmOff(false)}
        onConfirm={turnOff}
      />
    </div>
  );
};

const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <section className={`rounded-2xl border border-primary bg-card p-6 shadow-xs ${className}`}>{children}</section>
);

const TurnOnCard: React.FC<{ status: AppAuthStatus; onTurnOn: () => void }> = ({ status, onTurnOn }) => {
  const loginShared = status.app_login.status === 'on';
  // The base API can already be on (Base API screen); this card then only adds app login
  const baseApiOn = status.api.enabled;
  const points = [
    ...(baseApiOn ? [`The base API stays on at ${status.api.base_path ?? status.api.public_id ?? 'its address'}; nothing about it changes.`] : []),
    'Two built-in roles are added: Anonymous and Authenticated. Every table starts locked until you set rules.',
    loginShared
      ? `App login is already set up for ${status.workspace_title}. App users get one account for every base of the workspace.`
      : `If no other base in ${status.workspace_title} uses app login yet, it’s set up now. App users get one account for every base of the workspace.`,
    'Next, make a public key for your app and a secret key for your server on API keys.',
    'You can turn it off any time. Your data, keys and rules are kept.',
  ];
  return (
    <Card>
      {baseApiOn && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">
          <Check className="w-4 h-4 shrink-0" />
          <span>
            The base API is on: Base API, Documentation, API reference and the logs are open. Keys, login and rules need app login.
          </span>
        </div>
      )}
      <h2 className="text-lg font-semibold text-primary">
        {baseApiOn ? `Turn on app login for ${status.base_title}?` : `Turn on the API for ${status.base_title}?`}
      </h2>
      <p className="mt-1 text-sm text-secondary">
        Your apps can then sign users in and use this base’s tables. Nothing in your tables is shared yet.
      </p>
      <ul className="mt-4 flex flex-col gap-2">
        {points.map((p) => (
          <li key={p} className="flex gap-2 text-sm text-gray-700">
            <Check className="w-4 h-4 mt-0.5 text-green-600 shrink-0" />
            <span>{p}</span>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={onTurnOn}
          disabled={!status.configured}
          className="px-4 h-10 rounded-xl btn-primary text-primary text-sm font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Power className="w-4 h-4" /> {baseApiOn ? 'Turn on app login' : 'Turn on API'}
        </button>
        {!status.configured && (
          <span className="text-sm text-secondary">
            App login (SERENI-AUTH) is not configured on this server. Ask your administrator.
            {baseApiOn ? '' : ' The base API alone can be turned on from Base API.'}
          </span>
        )}
      </div>
    </Card>
  );
};

const TurningOnCard: React.FC<{ status: AppAuthStatus }> = ({ status }) => (
  <Card>
    <div className="flex items-center gap-2">
      <Loader2 className="w-5 h-5 animate-spin text-green-600" />
      <h2 className="text-lg font-semibold text-primary">Turning on the API for {status.base_title}…</h2>
    </div>
    <ul className="mt-4 flex flex-col gap-2 text-sm text-gray-700">
      <li className="flex gap-2"><Loader2 className="w-4 h-4 mt-0.5 animate-spin text-gray-400" /> App login for {status.workspace_title}</li>
      <li className="flex gap-2"><Loader2 className="w-4 h-4 mt-0.5 animate-spin text-gray-400" /> Built-in roles</li>
      <li className="flex gap-2"><Loader2 className="w-4 h-4 mt-0.5 animate-spin text-gray-400" /> Access rules for {status.grants.tables} {status.grants.tables === 1 ? 'table' : 'tables'}</li>
    </ul>
  </Card>
);

const FailedCard: React.FC<{ message: string; baseTitle: string; onRetry: () => void }> = ({ message, baseTitle, onRetry }) => (
  <Card className="border-red-200 bg-red-50/40">
    <div className="flex items-start gap-3" role="alert">
      <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
      <div className="flex-1">
        <h2 className="text-base font-semibold text-red-800">The API couldn’t be turned on</h2>
        <p className="mt-1 text-sm text-red-700">{message} The API for {baseTitle} is still off.</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 px-4 h-9 rounded-xl border border-red-300 bg-white text-sm font-medium text-red-700 hover:bg-red-50 flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" /> Try again
        </button>
      </div>
    </div>
  </Card>
);

const CopyButton: React.FC<{ text: string; label: string }> = ({ text, label }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
    >
      {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
    </button>
  );
};

const ApiCard: React.FC<{ status: AppAuthStatus; onTurnOff: () => void; turningOff: boolean }> = ({ status, onTurnOff, turningOff }) => {
  const others = status.app_login.other_bases_on;
  return (
    <Card>
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-primary">API for {status.base_title}</h2>
            <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">On</span>
          </div>
          <div className="mt-2 flex items-center gap-1">
            <code className="rounded-md bg-gray-100 px-2 py-1 text-sm text-gray-800">{status.api.public_id}</code>
            {status.api.public_id && <CopyButton text={status.api.public_id} label="Copy base ID" />}
          </div>
          <p className="mt-2 text-sm text-secondary">
            Turned on {formatDate(status.api.enabled_at)}.{' '}
            {others > 0
              ? `App login is shared with ${others} other ${others === 1 ? 'base' : 'bases'} of ${status.workspace_title}.`
              : `App users of ${status.workspace_title} sign in with one account for every base that turns its API on.`}
          </p>
        </div>
        <button
          type="button"
          onClick={onTurnOff}
          disabled={turningOff}
          className="px-3 h-9 rounded-xl border text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 flex items-center gap-2 shrink-0"
        >
          {turningOff ? <Loader2 className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />} Turn off
        </button>
      </div>
    </Card>
  );
};

const Checklist: React.FC<{ items: ChecklistItem[]; onSync: () => void; syncing: boolean }> = ({ items, onSync, syncing }) => {
  const navigate = useNavigate();
  const { workspaceId, baseId } = useParams();
  const done = items.filter((i) => i.done).length;
  return (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-primary">Setup checklist</h2>
        <span className="text-sm text-secondary">
          {done} of {items.length} done
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full rounded-full bg-gray-100 overflow-hidden" aria-hidden>
        <div className="h-full bg-green-500 transition-all" style={{ width: `${(done / Math.max(items.length, 1)) * 100}%` }} />
      </div>
      <ol className="mt-4 flex flex-col divide-y divide-gray-100">
        {items.map((item) => {
          const step = STEPS[item.key];
          return (
            <li key={item.key} className="flex items-start gap-3 py-3">
              {item.done ? (
                <span className="w-5 h-5 rounded-full bg-green-600 flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-3.5 h-3.5 text-white" />
                </span>
              ) : item.pending ? (
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-5 h-5 text-gray-300 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`text-sm font-medium ${item.done ? 'text-gray-500' : 'text-primary'}`}>{step?.title ?? item.key}</span>
                  {item.pending && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Pending</span>}
                </div>
                <p className="mt-0.5 text-sm text-secondary">{item.detail}</p>
              </div>
              {item.pending ? (
                <button
                  type="button"
                  onClick={onSync}
                  disabled={syncing}
                  className="px-3 h-8 rounded-lg border text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} /> Sync now
                </button>
              ) : (
                step?.screen && (
                  <button
                    type="button"
                    onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/${step.screen}`)}
                    className="px-3 h-8 rounded-lg text-sm font-medium text-green-700 hover:bg-green-50 shrink-0"
                  >
                    {step.cta}
                  </button>
                )
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
};

const Warnings: React.FC<{ status: AppAuthStatus; onSync: () => void; syncing: boolean }> = ({ status, onSync, syncing }) => (
  <Card className="border-amber-200 bg-amber-50/40">
    <h2 className="text-base font-semibold text-primary">Check before going live</h2>
    <ul className="mt-3 flex flex-col gap-3">
      {status.warnings.map((w) => (
        <li key={`${w.kind}-${w.table_id ?? ''}`} className="flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span className="flex-1 text-sm text-gray-800">{w.message}</span>
          {w.kind === 'grants_pending' && (
            <button
              type="button"
              onClick={onSync}
              disabled={syncing}
              className="px-3 h-8 rounded-lg border bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 shrink-0"
            >
              Sync now
            </button>
          )}
        </li>
      ))}
    </ul>
  </Card>
);

const ConnectCard: React.FC<{ status: AppAuthStatus }> = ({ status }) => {
  const snippet = `npm install @serenibase/sdk

import { createClient } from '@serenibase/sdk'

const sb = createClient({
  url: '${API_BASE_URL}',
  baseId: '${status.api.public_id ?? ''}',
  key: '${status.public_key ?? '<your public key, pk_…>'}',
})

await sb.auth.signIn({ email, password })
const rows = await sb.table('Orders').list({ limit: 50 })`;
  return (
    <Card>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-primary">Connect your app</h2>
          <p className="mt-1 text-sm text-secondary">
            {status.public_key
              ? 'Filled in with this base’s ID and its public key. The public key is safe to ship in your app.'
              : 'Filled in with this base’s ID. Add a public key from API keys.'}
          </p>
        </div>
        <CopyButton text={snippet} label="Copy snippet" />
      </div>
      <pre className="mt-4 overflow-x-auto rounded-xl bg-gray-900 p-4 text-[13px] leading-relaxed text-gray-100">
        <code>{snippet}</code>
      </pre>
    </Card>
  );
};

export default OverviewScreen;
