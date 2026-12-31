// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { BookOpen, Check, Copy, AlertTriangle, RefreshCw, Loader2, XCircle, ExternalLink, FileCode2 } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { developerKeys, useDisableAppAuth, useEnableAppAuth, useSyncAppAuth } from '../../../hooks/useDeveloper';
import { useBaseApi, useDocsUrls, useEnableBaseApi, useUpdateBaseApiSettings } from '../../../components/platform/useBaseApi';
import { getApiOrigin, type BaseApiFeature } from '../../../service/clientService';
import { apiErrorMessage } from '../../../utils/apiErrors';
import type { AppAuthStatus, ChecklistItem, ChecklistKey, ServiceStatus } from '../../../types/developer';
import { apiBaseUrl } from '../docsUrls';
import { Badge, Button, Columns, ConfirmModal, CopyButton, Note, Screen, buttonClass, formatDate, linkClass } from './ui';

interface Props {
  baseId: string;
  workspaceId?: string;
  status: AppAuthStatus;
}

// Title and link of each checklist step; the server sends done, pending and the detail text
const STEPS: Record<ChecklistKey, { title: string; screen?: string; cta?: string }> = {
  api_on: { title: 'API on', screen: 'keys', cta: 'View keys' },
  keys_made: { title: 'Keys made', screen: 'keys', cta: 'Manage keys' },
  rules_set: { title: 'Access rules set', screen: 'rules', cta: 'Set rules' },
  grants_in_step: { title: 'Rules in step with the login service' },
  login_settings_saved: { title: 'Login settings saved', screen: 'login', cta: 'Edit' },
};

// Developer › Overview. The base API (address, docs, base management) and app login (SERENI-AUTH) on one
// screen, as in the mockup: the API card, the Base API card, then the warnings, the setup checklist and
// the Connect snippet once app login is on.
const OverviewScreen: React.FC<Props> = ({ baseId, status }) => {
  const enable = useEnableAppAuth(baseId);
  const disable = useDisableAppAuth(baseId);
  const sync = useSyncAppAuth(baseId);
  const enableBaseApi = useEnableBaseApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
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
  // The workspace's Developer turns app login on first; each base then adds its app
  const workspaceOff = status.configured && status.app_login.status !== 'on';
  const openWorkspace = () => navigate(`/workspace/${status.workspace_id}/developer`);

  return (
    <Screen title="Overview" intro={`Developer tools for the ${status.base_title} base: its API, app login and access rules.`}>
      {workspaceOff && baseApiOn && (
        <Note action={<Button onClick={openWorkspace}>Open workspace</Button>}>
          App login is off for {status.workspace_title}, so this base’s API refuses every request, secret keys included.
        </Note>
      )}
      <MissingServices services={status.services} />
      {state === 'enabling' && <TurningOnCard status={status} />}
      {state === 'failed' && (
        <FailedCard
          message={(enable.error as Error | null)?.message || status.last_error || 'Something went wrong.'}
          baseTitle={status.base_title}
          onRetry={turnOn}
        />
      )}
      {(state === 'enabling' || (state === 'failed' && !baseApiOn)) && (
        <Card labelledBy="turns-on-title" className="flex flex-col gap-4">
          <h2 id="turns-on-title" className={HEADING}>What turning it on does</h2>
          <TurnOnPoints status={status} />
        </Card>
      )}

      {/* Nothing on yet */}
      {state === 'off' && !baseApiOn && (
        <TurnOnCard
          status={status}
          onTurnOn={turnOn}
          onTurnOnBaseApi={turnOnBaseApi}
          turningOnBaseApi={enableBaseApi.isPending}
          workspaceOff={workspaceOff}
          onOpenWorkspace={openWorkspace}
        />
      )}

      {baseApiOn && state !== 'enabling' && (
        <>
          <ApiCard status={status} appLoginOn={appLoginOn} onTurnOff={() => setConfirmOff(true)} turningOff={disable.isPending} />
          <BaseApiCard baseId={baseId} status={status} appLoginOn={appLoginOn} />
        </>
      )}

      {/* The base API is on, app login is not */}
      {state === 'off' && baseApiOn && (
        <TurnOnCard status={status} onTurnOn={turnOn} workspaceOff={workspaceOff} onOpenWorkspace={openWorkspace} />
      )}

      {appLoginOn && (
        <>
          {status.warnings.length > 0 && <Warnings status={status} onSync={syncNow} syncing={sync.isPending} />}
          <Columns>
            <Checklist items={status.checklist} onSync={syncNow} syncing={sync.isPending} />
            <ConnectCard status={status} />
          </Columns>
        </>
      )}

      <ConfirmModal
        isOpen={confirmOff}
        title={`Turn off the API for ${status.base_title}?`}
        message="Your apps stop working with this base until you turn it on again. Keys, roles, rules and app users are kept."
        confirmLabel="Turn off API"
        onClose={() => setConfirmOff(false)}
        onConfirm={turnOff}
      />
    </Screen>
  );
};

// The services this server needs that are not set up or don't answer, and what doesn't work without them
const MissingServices: React.FC<{ services?: ServiceStatus[] }> = ({ services = [] }) => {
  const missing = services.filter((s) => s.state !== 'ok');
  if (missing.length === 0) return null;
  return (
    <section aria-labelledby="services-title" className="flex flex-col gap-3">
      <h2 id="services-title" className={HEADING}>Services that need attention</h2>
      {missing.map((s) => (
        <Note key={s.key}>{s.message || `${s.name} doesn’t answer.`}</Note>
      ))}
    </section>
  );
};

const HEADING = 'text-[14px] font-semibold text-primary';

const Card: React.FC<{ children: React.ReactNode; className?: string; labelledBy?: string }> = ({ children, className = '', labelledBy }) => (
  <section aria-labelledby={labelledBy} className={`min-w-0 rounded-xl border border-primary bg-card p-6 shadow-xs ${className}`}>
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
      className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${checked ? 'bg-brand-600 justify-end' : 'bg-gray-300 justify-start'}`}
    >
      <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
    </span>
    {busy ? <Loader2 className="w-4 h-4 animate-spin text-gray-400" /> : <span>{checked ? 'On' : 'Off'}</span>}
  </button>
);

const Tick: React.FC<{ label?: string }> = ({ label }) => (
  <span
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
    className="w-6 h-6 rounded-full bg-brand-600 text-black flex items-center justify-center shrink-0"
  >
    <Check className="w-3.5 h-3.5" />
  </span>
);

// What turning on does, as tiles
const TurnOnPoints: React.FC<{ status: AppAuthStatus }> = ({ status }) => {
  const loginShared = status.app_login.status === 'on';
  const points = [
    'Two built-in roles are added: Anonymous and Authenticated. Every table starts locked until you set rules.',
    loginShared
      ? `${status.base_title} becomes an app of ${status.workspace_title}. App users sign in with one account for every base of the workspace.`
      : `App login must be on for ${status.workspace_title} first. App users then sign in with one account for every base of the workspace.`,
    'Next, make a public key for your app and a secret key for your server on API keys.',
    'You can turn it off any time. Your data, keys and rules are kept.',
  ];
  return (
    <ul className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-sm leading-normal">
      {points.map((p) => (
        <li key={p} className="flex items-start gap-3.5 rounded-xl border bg-gray-50 px-5 py-4 text-primary">
          <Tick />
          <span className="pt-px">{p}</span>
        </li>
      ))}
    </ul>
  );
};

const TurnOnCard: React.FC<{
  status: AppAuthStatus;
  onTurnOn: () => void;
  // Only while the base API is off: turns it on without app login
  onTurnOnBaseApi?: () => void;
  turningOnBaseApi?: boolean;
  // App login is off for the workspace: the base can't turn its API on yet
  workspaceOff?: boolean;
  onOpenWorkspace?: () => void;
}> = ({ status, onTurnOn, onTurnOnBaseApi, turningOnBaseApi, workspaceOff, onOpenWorkspace }) => {
  // The base API can already be on; this card then only adds app login
  const baseApiOn = status.api.enabled;
  return (
    <Card labelledBy="turn-on-title" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex-[1_1_22rem] min-w-0">
          <h2 id="turn-on-title" className="text-[16px] font-semibold text-primary">
            {baseApiOn ? `Turn on app login for ${status.base_title}?` : `Turn on the API for ${status.base_title}?`}
          </h2>
          <p className="mt-1 text-sm text-secondary leading-relaxed">
            {baseApiOn
              ? 'Your apps can then sign users in, with keys and access rules for this base’s tables. The base API stays as it is.'
              : 'Your apps can then sign users in and use this base’s tables. Nothing in your tables is shared yet.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!status.configured && onTurnOnBaseApi && (
            <Button className="h-11!" busy={turningOnBaseApi} onClick={onTurnOnBaseApi}>
              Turn on base API only
            </Button>
          )}
          <Button variant="primary" className="h-11! px-6!" onClick={onTurnOn} disabled={!status.configured || workspaceOff}>
            {baseApiOn ? 'Turn on app login' : 'Turn on API'}
          </Button>
        </div>
      </div>
      {workspaceOff && (
        <Note tone="blue" action={onOpenWorkspace && <Button onClick={onOpenWorkspace}>Open workspace</Button>}>
          Turn on app login for {status.workspace_title} first, in the workspace’s Developer. Then this base can turn its API on.
        </Note>
      )}
      {!status.configured && (
        <Note>
          App login (SERENI-AUTH) is not configured on this server. Ask your administrator.
          {onTurnOnBaseApi && ' You can still turn on the base API alone: its address, docs, logs and base management.'}
        </Note>
      )}
      <TurnOnPoints status={status} />
    </Card>
  );
};

const TurningOnCard: React.FC<{ status: AppAuthStatus }> = ({ status }) => {
  const steps = [
    `An app for ${status.base_title}`,
    'Built-in roles',
    `Access rules for ${status.grants.tables} ${status.grants.tables === 1 ? 'table' : 'tables'}`,
  ];
  return (
    <section role="status" className="rounded-xl border border-blue-200 bg-card p-6 shadow-xs flex flex-col gap-5">
      <div className="flex items-center gap-3 text-blue-700">
        <Loader2 className="w-5 h-5 animate-spin" />
        <h2 className="text-[15px] font-semibold">Turning on the API for {status.base_title}…</h2>
      </div>
      <ul className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-sm text-secondary">
        {steps.map((s) => (
          <li key={s} className="flex items-center gap-3 rounded-xl border px-4 py-4">
            <Loader2 className="w-4 h-4 shrink-0 animate-spin text-gray-500" /> {s}
          </li>
        ))}
      </ul>
    </section>
  );
};

const FailedCard: React.FC<{ message: string; baseTitle: string; onRetry: () => void }> = ({ message, baseTitle, onRetry }) => (
  <section role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 flex items-center gap-4 text-red-800">
    <XCircle className="w-6 h-6 shrink-0" />
    <div className="flex-1 min-w-0">
      <h2 className="text-[15px] font-semibold">The API couldn’t be turned on</h2>
      <p className="mt-0.5 text-sm leading-normal">{message} The API for {baseTitle} is still off.</p>
    </div>
    <Button variant="primary" icon={<RefreshCw className="w-4 h-4" />} onClick={onRetry}>
      Try again
    </Button>
  </section>
);

// The mockup's API card: name, On, the bs_ ID, when it was turned on, and the switch
const ApiCard: React.FC<{ status: AppAuthStatus; appLoginOn: boolean; onTurnOff: () => void; turningOff: boolean }> = ({
  status,
  appLoginOn,
  onTurnOff,
  turningOff,
}) => {
  const others = status.app_login.other_bases_on;
  return (
    <Card labelledBy="api-title" className="flex items-center gap-6">
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id="api-title" className={HEADING}>API for {status.base_title}</h2>
          <Badge tone="green">On</Badge>
          {!appLoginOn && <Badge>App login off</Badge>}
          {status.api.public_id && (
            <span className="inline-flex items-center">
              <code className="font-mono text-xs text-secondary">{status.api.public_id}</code>
              <CopyButton text={status.api.public_id} label="Copy base API ID" />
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

// The base API (formerly the Base API popup): its address, a request to try, the live docs and the Base
// management and User management API switches
const BaseApiCard: React.FC<{ baseId: string; status: AppAuthStatus; appLoginOn: boolean }> = ({ baseId, status, appLoginOn }) => {
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: api } = useBaseApi(baseId);
  const update = useUpdateBaseApiSettings();

  const basePath = api?.base_path ?? status.api.base_path ?? '';
  const baseUrl = `${getApiOrigin()}${basePath}`;
  const { urls: docs, isPrivate: docsPrivate } = useDocsUrls(baseId, baseUrl);
  const management = api?.settings?.base_management;
  const managementOn = management?.enabled ?? false;
  const users = api?.settings?.user_management;
  const usersOn = users?.enabled ?? false;
  const [confirming, setConfirming] = useState<BaseApiFeature | null>(null);

  const setFeature = async (feature: BaseApiFeature, name: string, enabled: boolean) => {
    try {
      await update.mutateAsync({ baseId, feature, enabled });
      void queryClient.invalidateQueries({ queryKey: developerKeys.appAuth(baseId) });
      toast.success(`${name} is ${enabled ? 'on' : 'off'}.`, { title: name });
    } catch (err) {
      toast.error(apiErrorMessage(err, `Could not change ${name.toLowerCase()}. Please try again.`), { title: 'Change failed' });
    }
  };
  const busy = (feature: BaseApiFeature) => update.isPending && update.variables?.feature === feature;

  const rows: { label: string; value: string; copy: string }[] = [
    { label: 'Base URL', value: baseUrl, copy: 'Copy base URL' },
    { label: 'Try it', value: `curl ${baseUrl}/tables -H "X-Api-Key: ${status.public_key ?? 'YOUR_API_KEY'}"`, copy: 'Copy request' },
  ];

  return (
    <Card labelledBy="base-api-title" className="flex flex-col gap-4 pb-3!">
      <div className="flex flex-col gap-1">
        <h2 id="base-api-title" className={HEADING}>Base API</h2>
        <p className="text-sm text-secondary">This base’s address. It stays the same, even if you rename the base.</p>
      </div>

      <dl className="flex flex-col">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-3 py-3 border-t border-primary">
            <dt className="w-24 shrink-0 text-sm text-secondary">{r.label}</dt>
            <dd className="flex-1 min-w-0 flex items-center gap-2">
              <code className="flex-1 min-w-0 truncate rounded-lg bg-gray-50 border border-primary px-3.5 h-10 leading-[2.375rem] font-mono text-xs text-primary">
                {r.value}
              </code>
              <CopyButton text={r.value} label={r.copy} className="w-10! h-10! rounded-xl! border border-gray-300 bg-card" />
            </dd>
          </div>
        ))}
        <div className="flex items-center gap-3 py-3 border-t border-primary">
          <dt className="w-24 shrink-0 text-sm text-secondary">Docs</dt>
          <dd className="flex-1 min-w-0 flex flex-wrap gap-2">
            <a href={docs.swagger} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
              Swagger UI <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
            </a>
            <a href={docs.redoc} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
              ReDoc <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
            </a>
            <a href={docs.spec} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
              OpenAPI spec <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
            </a>
            <Button icon={<FileCode2 className="w-4 h-4" />} onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/reference`)}>
              API reference
            </Button>
            <button type="button" className={`${linkClass} self-center`} onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/docs`)}>
              {docsPrivate ? 'Private: share a link' : 'Public: who can open them'}
            </button>
          </dd>
        </div>
        <div className="flex items-center gap-6 py-3 border-t border-primary">
          <div className="flex-1 min-w-0 flex flex-col gap-0.5">
            <span className="text-sm font-medium text-primary">Base management API</span>
            <span className="text-xs leading-snug text-secondary">
              Create, update and delete tables, columns and constraints from your server. Needs a secret key that can change tables and fields, or a role that can (Roles & rules).
              {managementOn && management?.enabled_at ? ` On since ${formatDate(management.enabled_at)}${management.enabled_by_name ? `, turned on by ${management.enabled_by_name}` : ''}.` : ''}
            </span>
            {managementOn && (
              <span className="text-xs leading-snug text-amber-700">Deleting a table or column through the API also deletes its data.</span>
            )}
          </div>
          <Switch checked={managementOn} onToggle={() => (managementOn ? void setFeature('base_management', 'Base management', false) : setConfirming('base_management'))} label="Base management API" disabled={!api || update.isPending} busy={busy('base_management')} />
        </div>
        {/* App users exist only with app login; a server without the feature sends no user_management */}
        {users && (appLoginOn || usersOn) && (
          <div className="flex items-center gap-6 py-3 border-t border-primary">
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="text-sm font-medium text-primary">User management API</span>
              <span className="text-xs leading-snug text-secondary">
                Add and list app users, change their roles and block them from your server. Needs a secret key that can manage app users, or a role that can (Roles & rules).
                {usersOn && users.enabled_at ? ` On since ${formatDate(users.enabled_at)}${users.enabled_by_name ? `, turned on by ${users.enabled_by_name}` : ''}.` : ''}
              </span>
              {usersOn && (
                <span className="text-xs leading-snug text-amber-700">
                  Blocking a user works on every base of {status.workspace_title}, not only this one.
                </span>
              )}
            </div>
            <Switch
              checked={usersOn}
              onToggle={() => (usersOn ? void setFeature('user_management', 'User management', false) : setConfirming('user_management'))}
              label="User management API"
              disabled={update.isPending}
              busy={busy('user_management')}
            />
          </div>
        )}
      </dl>
      <ConfirmModal
        isOpen={confirming === 'base_management'}
        title="Turn on the Base management API?"
        message={`Servers with a secret key that can change tables and fields, and users whose role can, will be able to create, change and delete the tables, columns and constraints of ${status.base_title}. Deleting a table or column also deletes its data. Keys that already have this permission work right away, and changes are recorded in your name.`}
        confirmLabel="Turn on"
        onClose={() => setConfirming(null)}
        onConfirm={() => {
          setConfirming(null);
          void setFeature('base_management', 'Base management', true);
        }}
      />
      <ConfirmModal
        isOpen={confirming === 'user_management'}
        title="Turn on the User management API?"
        message={`Servers with a secret key that can manage app users, and users whose role can, will be able to add and list this base’s app users, change their roles on ${status.base_title} and block them. App users have one account for all of ${status.workspace_title}, so blocking a user here blocks them on every base of the workspace.`}
        confirmLabel="Turn on"
        onClose={() => setConfirming(null)}
        onConfirm={() => {
          setConfirming(null);
          void setFeature('user_management', 'User management', true);
        }}
      />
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
        <h2 id="checklist-title" className={HEADING}>Setup checklist</h2>
        <span className="text-xs leading-snug text-secondary">
          {done} of {items.length} done
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-gray-200 overflow-hidden" aria-hidden>
        <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(done / Math.max(items.length, 1)) * 100}%` }} />
      </div>
      <ol className="flex flex-col">
        {items.map((item) => {
          const step = STEPS[item.key];
          return (
            <li key={item.key} className="flex items-center gap-3.5 py-3.5 border-t border-primary last:pb-0">
              {item.done ? (
                <Tick label="Done" />
              ) : item.pending ? (
                <AlertTriangle aria-label="Pending" className="w-6 h-6 p-0.5 text-amber-500 shrink-0" />
              ) : (
                <span role="img" aria-label="To do" className="w-6 h-6 rounded-full border-2 border-gray-300 shrink-0" />
              )}
              <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-primary">{step?.title ?? item.key}</span>
                  {item.pending && <Badge tone="amber">Pending</Badge>}
                </span>
                <span className="text-xs leading-snug text-secondary">{item.detail}</span>
              </div>
              {item.pending ? (
                <Button variant="primary" busy={syncing} icon={<RefreshCw className="w-4 h-4" />} onClick={onSync}>
                  Sync now
                </Button>
              ) : (
                step?.screen && (
                  <Button onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/${step.screen}`)}>{step.cta}</Button>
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
  <section aria-labelledby="warn-title" className="flex flex-col gap-3">
    <h2 id="warn-title" className={HEADING}>Check before going live</h2>
    {status.warnings.map((w) => (
      <Note
        key={`${w.kind}-${w.table_id ?? ''}`}
        action={
          w.kind === 'grants_pending' && (
            <Button busy={syncing} onClick={onSync}>
              Sync now
            </Button>
          )
        }
      >
        {w.message}
      </Note>
    ))}
  </section>
);

const ConnectCard: React.FC<{ status: AppAuthStatus }> = ({ status }) => {
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const snippet = `npm install @serenibase/js

import { createClient } from '@serenibase/js'

const sb = createClient({
  url: '${apiBaseUrl(status)}',
  key: '${status.public_key ?? '<your public key, pk_…>'}',
})

await sb.auth.signIn({ email, password })
const page = await sb.table('Orders').limit(50).list()
console.log(page.data)`;
  return (
    <Card labelledBy="connect-title" className="flex flex-col gap-3.5">
      <h2 id="connect-title" className={HEADING}>Connect your app</h2>
      <p className="text-sm text-secondary">
        {status.public_key
          ? 'Already filled in with this base’s address and its public key. The public key is safe to ship in your app.'
          : 'Filled in with this base’s address. Add a public key from API keys.'}
      </p>
      <div className="flex-1 overflow-x-auto rounded-xl bg-[#181D27]">
        <pre className="m-0 px-5 py-4 text-xs leading-[1.8] text-[#EDEDED] font-mono">
          <code>{snippet}</code>
        </pre>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          icon={copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          onClick={() => {
            void navigator.clipboard?.writeText(snippet);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? 'Copied' : 'Copy snippet'}
        </Button>
        <Button icon={<BookOpen className="w-4 h-4" />} onClick={() => navigate(`/workspace/${workspaceId}/base/${status.base_id}/developer/docs?tab=sdk`)}>
          SDK documentation
        </Button>
      </div>
    </Card>
  );
};

export default OverviewScreen;
