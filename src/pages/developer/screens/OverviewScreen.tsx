// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Copy, AlertTriangle, RefreshCw, Loader2, XCircle, Circle, ExternalLink, FileCode2 } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import DeleteConfirmModal from '../../../components/modals/DeleteConfirmModal';
import { developerKeys, useDisableAppAuth, useEnableAppAuth, useSyncAppAuth } from '../../../hooks/useDeveloper';
import { useBaseApi, useEnableBaseApi, useUpdateBaseApiSettings } from '../../../components/platform/useBaseApi';
import { liveDocsUrls } from '../../../components/platform/LiveDocsLinks';
import { getApiOrigin } from '../../../service/clientService';
import { apiErrorMessage } from '../../../utils/apiErrors';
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

const PRIMARY_BUTTON =
  'min-h-[44px] px-[18px] rounded-xl btn-primary text-primary text-sm font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed';
const SECONDARY_BUTTON =
  'min-h-[40px] px-3.5 rounded-xl border border-[#D5D7DA] bg-white text-sm font-medium text-primary hover:bg-gray-50 inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed';

// Developer › Overview. The base API (address, docs, base management) and app login (SERENI-AUTH) on one
// screen, as in the mockup: the API card, the Base API card, then the setup checklist, the warnings and the
// Connect snippet once app login is on.
const OverviewScreen: React.FC<Props> = ({ baseId, status }) => {
  const enable = useEnableAppAuth(baseId);
  const disable = useDisableAppAuth(baseId);
  const sync = useSyncAppAuth(baseId);
  const enableBaseApi = useEnableBaseApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirmOff, setConfirmOff] = useState(false);

  const turnOn = () =>
    enable.mutate(undefined, {
      onSuccess: () => toast.success(`The API is on for ${status.base_title}`),
      // A refused step also shows the failed card; a request that never reached the login service
      // (e.g. not configured) leaves the state off, so the toast is the only message
      onError: (e) => toast.error((e as Error).message),
    });
  // The base API alone (no SERENI-AUTH needed): its address, docs, logs and base management
  const turnOnBaseApi = () =>
    enableBaseApi.mutate(baseId, {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: developerKeys.appAuth(baseId) });
        toast.success(`The base API is on for ${status.base_title}`);
      },
      onError: (e) => toast.error(apiErrorMessage(e, 'Could not turn on the base API. Please try again.')),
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
  const appLoginOn = state === 'on';
  const baseApiOn = appLoginOn || status.api.enabled;

  return (
    <div className="max-w-[880px] mx-auto px-8 py-8 flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold text-primary">Overview</h1>
        <p className="text-sm text-secondary">
          Developer tools for the {status.base_title} base: its API, app login and access rules.
        </p>
      </div>

      {state === 'enabling' && <TurningOnCard status={status} />}
      {state === 'failed' && (
        <FailedCard
          message={(enable.error as Error | null)?.message || status.last_error || 'Something went wrong.'}
          baseTitle={status.base_title}
          onRetry={turnOn}
        />
      )}

      {/* Nothing on yet */}
      {state === 'off' && !baseApiOn && (
        <TurnOnCard status={status} onTurnOn={turnOn} onTurnOnBaseApi={turnOnBaseApi} turningOnBaseApi={enableBaseApi.isPending} />
      )}

      {baseApiOn && state !== 'enabling' && (
        <>
          <ApiCard status={status} appLoginOn={appLoginOn} onTurnOff={() => setConfirmOff(true)} turningOff={disable.isPending} />
          <BaseApiCard baseId={baseId} status={status} />
        </>
      )}

      {/* The base API is on, app login is not */}
      {state === 'off' && baseApiOn && <TurnOnCard status={status} onTurnOn={turnOn} />}

      {appLoginOn && (
        <>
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

const Card: React.FC<{ children: React.ReactNode; className?: string; labelledBy?: string }> = ({ children, className = '', labelledBy }) => (
  <section aria-labelledby={labelledBy} className={`rounded-xl border border-[#EDEDED] bg-card p-6 ${className}`}>
    {children}
  </section>
);

// The mockup's switch: a 44×24 track, the label beside it
const Switch: React.FC<{ checked: boolean; onToggle: () => void; label: string; disabled?: boolean; busy?: boolean }> = ({
  checked,
  onToggle,
  label,
  disabled,
  busy,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onToggle}
    disabled={disabled || busy}
    className="min-h-[44px] px-1 flex items-center gap-2.5 text-sm font-medium text-primary shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
  >
    <span
      aria-hidden
      className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${checked ? 'bg-[#079455] justify-end' : 'bg-gray-300 justify-start'}`}
    >
      <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
    </span>
    {busy ? <Loader2 className="w-4 h-4 animate-spin text-gray-400" /> : <span>{checked ? 'On' : 'Off'}</span>}
  </button>
);

const Pill: React.FC<{ tone: 'green' | 'gray'; children: React.ReactNode }> = ({ tone, children }) => (
  <span
    className={`rounded-full px-2 py-0.5 text-xs font-medium border ${
      tone === 'green' ? 'bg-[#EFFCF7] border-[#9CF6D0] text-[#067647]' : 'bg-gray-50 border-gray-200 text-gray-600'
    }`}
  >
    {children}
  </span>
);

const TurnOnCard: React.FC<{
  status: AppAuthStatus;
  onTurnOn: () => void;
  // Only while the base API is off: turns it on without app login
  onTurnOnBaseApi?: () => void;
  turningOnBaseApi?: boolean;
}> = ({ status, onTurnOn, onTurnOnBaseApi, turningOnBaseApi }) => {
  const loginShared = status.app_login.status === 'on';
  // The base API can already be on; this card then only adds app login
  const baseApiOn = status.api.enabled;
  const points = [
    'Two built-in roles are added: Anonymous and Authenticated. Every table starts locked until you set rules.',
    loginShared
      ? `App login is already set up for ${status.workspace_title}. App users get one account for every base of the workspace.`
      : `If no other base in ${status.workspace_title} uses app login yet, it’s set up now. App users get one account for every base of the workspace.`,
    'Next, make a public key for your app and a secret key for your server on API keys.',
    'You can turn it off any time. Your data, keys and rules are kept.',
  ];
  return (
    <Card labelledBy="turn-on-title" className="p-7 flex flex-col gap-[18px]">
      <h2 id="turn-on-title" className="text-xl font-semibold text-primary">
        {baseApiOn ? `Turn on app login for ${status.base_title}?` : `Turn on the API for ${status.base_title}?`}
      </h2>
      <p className="text-sm text-secondary leading-relaxed">
        {baseApiOn
          ? 'Your apps can then sign users in, with keys and access rules for this base’s tables. The base API stays as it is.'
          : 'Your apps can then sign users in and use this base’s tables. Nothing in your tables is shared yet.'}
      </p>
      <ul className="flex flex-col gap-3 text-sm leading-normal">
        {points.map((p) => (
          <li key={p} className="flex gap-2.5 text-primary">
            <Check className="w-4 h-4 mt-0.5 text-[#067647] shrink-0" aria-hidden />
            <span>{p}</span>
          </li>
        ))}
      </ul>
      {!status.configured && (
        <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-secondary">
          App login (SERENI-AUTH) is not configured on this server. Ask your administrator.
          {onTurnOnBaseApi && ' You can still turn on the base API alone: its address, docs, logs and base management.'}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {!status.configured && onTurnOnBaseApi && (
          <button type="button" onClick={onTurnOnBaseApi} disabled={turningOnBaseApi} className={SECONDARY_BUTTON}>
            {turningOnBaseApi && <Loader2 className="w-4 h-4 animate-spin" />}
            Turn on base API only
          </button>
        )}
        <button type="button" onClick={onTurnOn} disabled={!status.configured} className={PRIMARY_BUTTON}>
          {baseApiOn ? 'Turn on app login' : 'Turn on API'}
        </button>
      </div>
    </Card>
  );
};

const TurningOnCard: React.FC<{ status: AppAuthStatus }> = ({ status }) => (
  <section role="status" className="rounded-xl border border-[#B2DDFF] bg-card p-6 flex flex-col gap-3">
    <div className="flex items-center gap-2">
      <Loader2 className="w-5 h-5 animate-spin text-[#175CD3]" />
      <h2 className="text-lg font-semibold text-[#175CD3]">Turning on the API for {status.base_title}…</h2>
    </div>
    <ul className="flex flex-col gap-2 text-sm text-gray-700">
      <li className="flex gap-2"><Loader2 className="w-4 h-4 mt-0.5 animate-spin text-gray-400" /> App login for {status.workspace_title}</li>
      <li className="flex gap-2"><Loader2 className="w-4 h-4 mt-0.5 animate-spin text-gray-400" /> Built-in roles</li>
      <li className="flex gap-2"><Loader2 className="w-4 h-4 mt-0.5 animate-spin text-gray-400" /> Access rules for {status.grants.tables} {status.grants.tables === 1 ? 'table' : 'tables'}</li>
    </ul>
  </section>
);

const FailedCard: React.FC<{ message: string; baseTitle: string; onRetry: () => void }> = ({ message, baseTitle, onRetry }) => (
  <section role="alert" className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-6 flex items-start gap-3 text-[#912018]">
    <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
    <div className="flex-1 flex flex-col gap-3">
      <h2 className="text-lg font-semibold">The API couldn’t be turned on</h2>
      <p className="text-sm leading-normal">{message} The API for {baseTitle} is still off.</p>
      <div>
        <button type="button" onClick={onRetry} className={PRIMARY_BUTTON}>
          <RefreshCw className="w-4 h-4" /> Try again
        </button>
      </div>
    </div>
  </section>
);

const CopyButton: React.FC<{ text: string; label: string }> = ({ text, label }) => {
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
      className="w-9 h-9 rounded-lg border border-[#D5D7DA] bg-white hover:bg-gray-50 text-gray-500 flex items-center justify-center shrink-0"
    >
      {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
    </button>
  );
};

// The mockup's API card: name, On, the bs_ ID, when it was turned on, and the switch
const ApiCard: React.FC<{ status: AppAuthStatus; appLoginOn: boolean; onTurnOff: () => void; turningOff: boolean }> = ({
  status,
  appLoginOn,
  onTurnOff,
  turningOff,
}) => {
  const others = status.app_login.other_bases_on;
  return (
    <Card labelledBy="api-title" className="px-6 py-5 flex flex-wrap items-center justify-between gap-4">
      <div className="flex-[1_1_360px] min-w-0 flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id="api-title" className="text-[17px] font-semibold text-primary">API for {status.base_title}</h2>
          <Pill tone="green">On</Pill>
          {!appLoginOn && <Pill tone="gray">App login off</Pill>}
          {status.api.public_id && (
            <span className="inline-flex items-center gap-1">
              <code className="font-mono text-xs text-secondary">{status.api.public_id}</code>
              <MiniCopy text={status.api.public_id} label="Copy base API ID" />
            </span>
          )}
        </div>
        <p className="text-sm text-secondary leading-normal">
          {status.api.enabled_at ? `Turned on ${formatDate(status.api.enabled_at)}. ` : ''}
          {!appLoginOn
            ? 'App login is off: API keys, access rules and app users need it.'
            : others > 0
              ? `App login is shared with ${others} other ${others === 1 ? 'base' : 'bases'} of ${status.workspace_title}.`
              : `App users of ${status.workspace_title} sign in with one account for every base that turns its API on.`}
        </p>
      </div>
      {/* Turning off takes app login and the API off together; without app login there is nothing to turn off here */}
      {appLoginOn && <Switch checked onToggle={onTurnOff} label={`API for ${status.base_title}`} busy={turningOff} />}
    </Card>
  );
};

const MiniCopy: React.FC<{ text: string; label: string }> = ({ text, label }) => {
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
      className="p-1 rounded-md hover:bg-gray-100 text-gray-400"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
};

// The base API (formerly the Base API popup): its address, a request to try, the live docs and the Base
// management API switch
const BaseApiCard: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: api } = useBaseApi(baseId);
  const update = useUpdateBaseApiSettings();

  const basePath = api?.base_path ?? status.api.base_path ?? '';
  const baseUrl = `${getApiOrigin()}${basePath}`;
  const docs = liveDocsUrls(baseUrl);
  const management = api?.settings?.base_management;
  const managementOn = management?.enabled ?? false;

  const toggleManagement = async () => {
    try {
      await update.mutateAsync({ baseId, enabled: !managementOn });
      void queryClient.invalidateQueries({ queryKey: developerKeys.appAuth(baseId) });
      toast.success(managementOn ? 'Base management is off.' : 'Base management is on.', { title: 'Base management' });
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not change base management. Please try again.'), { title: 'Change failed' });
    }
  };

  const rows: { label: string; value: string; copy: string }[] = [
    { label: 'Base URL', value: baseUrl, copy: 'Copy base URL' },
    { label: 'Try it', value: `curl ${baseUrl}/tables`, copy: 'Copy request' },
  ];

  return (
    <Card labelledBy="base-api-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="base-api-title" className="text-[17px] font-semibold text-primary">Base API</h2>
        <p className="text-sm text-secondary">This base’s address. It stays the same, even if you rename the base.</p>
      </div>

      <dl className="flex flex-col">
        {rows.map((r) => (
          <div key={r.label} className="flex flex-wrap items-center gap-3 py-3 border-t border-[#F5F5F5]">
            <dt className="w-24 shrink-0 text-sm text-secondary">{r.label}</dt>
            <dd className="flex-[1_1_320px] min-w-0 flex items-center gap-2">
              <code className="flex-1 min-w-0 truncate rounded-lg bg-gray-50 border border-[#EDEDED] px-3 py-2 font-mono text-[13px] text-primary">
                {r.value}
              </code>
              <CopyButton text={r.value} label={r.copy} />
            </dd>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3 py-3 border-t border-[#F5F5F5]">
          <dt className="w-24 shrink-0 text-sm text-secondary">Docs</dt>
          <dd className="flex-[1_1_320px] flex flex-wrap gap-2">
            <a href={docs.swagger} target="_blank" rel="noopener noreferrer" className={SECONDARY_BUTTON}>
              Swagger UI <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
            </a>
            <a href={docs.redoc} target="_blank" rel="noopener noreferrer" className={SECONDARY_BUTTON}>
              ReDoc <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
            </a>
            <a href={docs.spec} target="_blank" rel="noopener noreferrer" className={SECONDARY_BUTTON}>
              OpenAPI spec <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
            </a>
            <button
              type="button"
              onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/reference`)}
              className={SECONDARY_BUTTON}
            >
              <FileCode2 className="w-4 h-4 text-gray-500" /> API reference
            </button>
          </dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-t border-[#F5F5F5]">
          <div className="flex-[1_1_360px] flex flex-col gap-0.5">
            <span className="text-[15px] font-medium text-primary">Base management API</span>
            <span className="text-[13px] text-secondary">
              Create, update and delete tables, columns and constraints through the API.
              {managementOn && management?.enabled_at ? ` On since ${formatDate(management.enabled_at)}.` : ''}
            </span>
          </div>
          <Switch checked={managementOn} onToggle={() => void toggleManagement()} label="Base management API" disabled={!api} busy={update.isPending} />
        </div>
      </dl>

      <div role="note" className="flex items-start gap-3 rounded-xl bg-[#FFFAEB] px-4 py-3.5 text-sm text-[#93370D] leading-normal">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Development only: until the request check ships, API keys are not checked, so anyone with this URL can read and change this
          base’s data. The API answers only on servers started with <code className="font-mono text-[13px]">PUBLIC_API_OPEN_ACCESS=true</code>.
        </span>
      </div>
    </Card>
  );
};

const Checklist: React.FC<{ items: ChecklistItem[]; onSync: () => void; syncing: boolean }> = ({ items, onSync, syncing }) => {
  const navigate = useNavigate();
  const { workspaceId, baseId } = useParams();
  const done = items.filter((i) => i.done).length;
  return (
    <Card labelledBy="checklist-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="checklist-title" className="text-[17px] font-semibold text-primary">Setup checklist</h2>
        <span className="text-[13px] text-secondary">
          {done} of {items.length} done
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#EDEDED] overflow-hidden" aria-hidden>
        <div className="h-full bg-[#079455] transition-all" style={{ width: `${(done / Math.max(items.length, 1)) * 100}%` }} />
      </div>
      <ol className="flex flex-col">
        {items.map((item) => {
          const step = STEPS[item.key];
          return (
            <li key={item.key} className="flex flex-wrap items-center gap-3.5 py-3.5 border-t border-[#F5F5F5]">
              {item.done ? (
                <span aria-label="Done" className="w-[26px] h-[26px] rounded-full btn-primary flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
              ) : item.pending ? (
                <AlertTriangle aria-label="Pending" className="w-[26px] h-[26px] p-0.5 text-amber-500 shrink-0" />
              ) : (
                <Circle aria-label="To do" className="w-[26px] h-[26px] text-[#A4A7AE] shrink-0" strokeWidth={1.5} />
              )}
              <div className="flex-[1_1_260px] min-w-0 flex flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-medium text-primary">{step?.title ?? item.key}</span>
                  {item.pending && <span className="rounded-full bg-[#FFFAEB] px-2 py-0.5 text-xs font-medium text-[#93370D]">Pending</span>}
                </span>
                <span className="text-[13px] text-secondary">{item.detail}</span>
              </div>
              {item.pending ? (
                <button type="button" onClick={onSync} disabled={syncing} className={PRIMARY_BUTTON.replace('min-h-[44px]', 'min-h-[40px]')}>
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} /> Sync now
                </button>
              ) : (
                step?.screen && (
                  <button
                    type="button"
                    onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/${step.screen}`)}
                    className={SECONDARY_BUTTON}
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
  <section aria-labelledby="warn-title" className="flex flex-col gap-2.5">
    <h2 id="warn-title" className="text-[17px] font-semibold text-primary">Check before going live</h2>
    {status.warnings.map((w) => (
      <div
        key={`${w.kind}-${w.table_id ?? ''}`}
        role="note"
        className="flex flex-wrap items-center gap-3 rounded-xl bg-[#FFFAEB] px-4 py-3.5 text-sm text-[#93370D] leading-normal"
      >
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span className="flex-[1_1_360px]">{w.message}</span>
        {w.kind === 'grants_pending' && (
          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="min-h-[38px] px-3.5 rounded-xl border border-[#FEDF89] bg-white text-[13px] text-[#93370D] disabled:opacity-50"
          >
            Sync now
          </button>
        )}
      </div>
    ))}
  </section>
);

const ConnectCard: React.FC<{ status: AppAuthStatus }> = ({ status }) => {
  const [copied, setCopied] = useState(false);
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
    <Card labelledBy="connect-title" className="flex flex-col gap-3.5">
      <h2 id="connect-title" className="text-[17px] font-semibold text-primary">Connect your app</h2>
      <p className="text-sm text-secondary">
        {status.public_key
          ? 'Already filled in with this base’s ID and its public key. The public key is safe to ship in your app.'
          : 'Filled in with this base’s ID. Add a public key from API keys.'}
      </p>
      <div className="overflow-x-auto rounded-xl bg-[#181D27]">
        <pre className="m-0 px-5 py-[18px] text-[13px] leading-[1.7] text-[#EDEDED] font-mono">
          <code>{snippet}</code>
        </pre>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(snippet);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className={PRIMARY_BUTTON}
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copied' : 'Copy snippet'}
        </button>
      </div>
    </Card>
  );
};

export default OverviewScreen;
