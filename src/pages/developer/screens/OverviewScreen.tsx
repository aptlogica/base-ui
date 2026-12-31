// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { BookOpen, Check, AlertTriangle, Download, RefreshCw, Loader2, XCircle, ExternalLink, FileCode2 } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { developerKeys, useDisableAppAuth, useEnableAppAuth, useSyncAppAuth } from '../../../hooks/useDeveloper';
import { useBaseApi, useDocsUrls, useEnableBaseApi, useUpdateBaseApiSettings } from '../../../components/platform/useBaseApi';
import { getApiOrigin, type BaseApiFeature } from '../../../service/clientService';
import { apiErrorMessage } from '../../../utils/apiErrors';
import type { AppAuthStatus, ChecklistItem, ChecklistKey, ServiceStatus } from '../../../types/developer';
import { apiBaseUrl } from '../docsUrls';
import { Badge, Button, Card, Columns, ConfirmModal, CopyButton, Note, Screen, SettingRow, Toggle, buttonClass, formatDate, linkClass } from './ui';

interface Props {
  baseId: string;
  workspaceId?: string;
  status: AppAuthStatus;
}

// Title and link of each checklist step; the server sends done, pending and the detail text
const STEPS: Record<ChecklistKey, { title: string; screen?: string; cta?: string }> = {
  api_on: { title: 'API on' },
  keys_made: { title: 'Keys made', screen: 'keys', cta: 'Make a key' },
  rules_set: { title: 'Access rules set', screen: 'rules', cta: 'Set rules' },
  grants_in_step: { title: 'Rules in step with the login service' },
  login_settings_saved: { title: 'Login settings saved', screen: 'login', cta: 'Edit' },
};

// Developer › Overview. The base API (address, docs, base management) and app login (SERENI-AUTH) on one
// screen, as in the mockup: the API card, then the warnings, the setup checklist and the Connect snippet once
// app login is on, and the Base API card.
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
  // The server warns about rules that didn't reach the login service; that there are none yet is a checklist step
  const noRules = status.checklist.some((i) => i.key === 'rules_set' && !i.done && !i.pending);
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
      {state === 'enabling' && <TurningOnCard status={status} />}
      {state === 'failed' && (
        <FailedCard
          message={(enable.error as Error | null)?.message || status.last_error || 'Something went wrong.'}
          baseTitle={status.base_title}
          onRetry={turnOn}
        />
      )}
      <MissingServices services={status.services} />
      {state === 'enabling' && (
        <Card title="What turning it on does">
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
        <ApiCard status={status} appLoginOn={appLoginOn} onTurnOff={() => setConfirmOff(true)} turningOff={disable.isPending} />
      )}

      {/* The base API is on, app login is not */}
      {state === 'off' && baseApiOn && (
        <TurnOnCard status={status} onTurnOn={turnOn} workspaceOff={workspaceOff} onOpenWorkspace={openWorkspace} />
      )}

      {appLoginOn && (
        <>
          {(status.warnings.length > 0 || noRules) && <Warnings status={status} noRules={noRules} onSync={syncNow} syncing={sync.isPending} />}
          <Columns>
            <Checklist items={status.checklist} onSync={syncNow} syncing={sync.isPending} />
            <ConnectCard status={status} />
          </Columns>
        </>
      )}

      {baseApiOn && state !== 'enabling' && <BaseApiCard baseId={baseId} status={status} appLoginOn={appLoginOn} />}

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

const HEADING = 'text-sm font-semibold text-primary';

const Tick: React.FC<{ label: string }> = ({ label }) => (
  <span role="img" aria-label={label} className="w-6 h-6 rounded-full bg-brand-600 text-[#0A0D12] flex items-center justify-center shrink-0">
    <Check className="w-[11px] h-[11px]" />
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
    <ul className="flex flex-wrap gap-4 text-sm">
      {points.map((p) => (
        <li key={p} className="flex-[1_1_300px] min-w-0 flex gap-3.5 rounded-xl border bg-gray-50 px-5 py-4 text-primary">
          <span aria-hidden className="w-2 h-2 mt-1.5 mx-1 shrink-0 rounded-full bg-green-500" />
          <span className="flex-1">{p}</span>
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
    <Card
      title={baseApiOn ? `Turn on app login for ${status.base_title}?` : `Turn on the API for ${status.base_title}?`}
      intro={
        baseApiOn
          ? 'Your apps can then sign users in, with keys and access rules for this base’s tables. The base API stays as it is.'
          : 'Your apps can then sign users in and use this base’s tables. Nothing in your tables is shared yet.'
      }
      actions={
        <>
          {!status.configured && onTurnOnBaseApi && (
            <Button busy={turningOnBaseApi} onClick={onTurnOnBaseApi}>
              Turn on base API only
            </Button>
          )}
          <Button variant="primary" onClick={onTurnOn} disabled={!status.configured || workspaceOff}>
            {baseApiOn ? 'Turn on app login' : 'Turn on API'}
          </Button>
        </>
      }
    >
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
    <section role="status" className="flex flex-col gap-5 rounded-xl border border-blue-200 p-6">
      <h2 className="flex items-center gap-3 text-sm font-semibold text-blue-700">
        <Loader2 className="w-5 h-5 animate-spin" />
        Turning on the API for {status.base_title}…
      </h2>
      <ul className="flex flex-wrap gap-4 text-sm text-primary">
        {steps.map((s) => (
          <li key={s} className="flex-[1_1_180px] min-w-0 flex items-center gap-3 rounded-xl border p-4">
            <Loader2 className="w-4 h-4 shrink-0 animate-spin text-blue-700" /> {s}
          </li>
        ))}
      </ul>
    </section>
  );
};

const FailedCard: React.FC<{ message: string; baseTitle: string; onRetry: () => void }> = ({ message, baseTitle, onRetry }) => (
  <section role="alert" className="flex flex-wrap items-center gap-4 rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">
    <XCircle className="w-6 h-6 shrink-0 text-red-700" />
    <div className="flex-[1_1_225px] min-w-0">
      <h2 className="text-sm font-semibold">The API couldn’t be turned on</h2>
      <p className="mt-0.5 text-sm">{message} The API for {baseTitle} is still off.</p>
    </div>
    <Button variant="primary" icon={<RefreshCw className="w-4 h-4" />} onClick={onRetry}>
      Try again
    </Button>
  </section>
);

// The API card: name, On, the bs_ ID, when it was turned on, and Turn off
const ApiCard: React.FC<{ status: AppAuthStatus; appLoginOn: boolean; onTurnOff: () => void; turningOff: boolean }> = ({
  status,
  appLoginOn,
  onTurnOff,
  turningOff,
}) => {
  const others = status.app_login.other_bases_on;
  return (
    <Card
      title={
        <>
          API for {status.base_title}
          <Badge tone="green">On</Badge>
          {!appLoginOn && <Badge>App login off</Badge>}
          {status.api.public_id && (
            <>
              <code className="font-mono font-semibold">{status.api.public_id}</code>
              <CopyButton text={status.api.public_id} label="Copy base API ID" />
            </>
          )}
        </>
      }
      // Turning off takes app login and the API off together; without app login there is nothing to turn off here
      actions={
        appLoginOn && (
          <Button busy={turningOff} onClick={onTurnOff}>
            Turn off
          </Button>
        )
      }
    >
      <p className="text-sm text-secondary">
        {status.api.enabled_at ? `Turned on ${formatDate(status.api.enabled_at)}. ` : ''}
        {!appLoginOn
          ? 'App login is off: API keys, access rules and app users need it.'
          : others > 0
            ? `App login is shared with ${others} other ${others === 1 ? 'base' : 'bases'} of ${status.workspace_title}.`
            : `App users of ${status.workspace_title} sign in with one account for every base that turns its API on.`}
      </p>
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

  const rows: { label: string; value: string; copy: string }[] = [
    { label: 'Base URL', value: baseUrl, copy: 'Copy base URL' },
    { label: 'Try it', value: `curl ${baseUrl}/tables -H "X-Api-Key: ${status.public_key ?? 'YOUR_API_KEY'}"`, copy: 'Copy request' },
  ];

  return (
    <Card title="Base API" intro="This base’s address. It stays the same, even if you rename the base.">
      <div className="flex flex-col">
        {rows.map((r) => (
          <AddressRow key={r.label} label={r.label}>
            <code className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border bg-gray-50 font-mono text-xs text-primary wrap-anywhere">{r.value}</code>
            <CopyButton text={r.value} label={r.copy} />
          </AddressRow>
        ))}
        <AddressRow label="Docs">
          <a href={docs.swagger} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
            Swagger UI <ExternalLink className="w-[11px] h-[11px] text-gray-500!" />
          </a>
          <a href={docs.redoc} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
            ReDoc <ExternalLink className="w-[11px] h-[11px] text-gray-500!" />
          </a>
          <a href={docs.spec} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
            <Download className="w-4 h-4" /> OpenAPI spec
          </a>
          <Button icon={<FileCode2 className="w-4 h-4" />} onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/reference`)}>
            API reference
          </Button>
          <button type="button" className={linkClass} onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/docs`)}>
            {docsPrivate ? 'Private: share a link' : 'Public: who can open them'}
          </button>
        </AddressRow>
        <SettingRow
          label="Base management API"
          hint={
            <>
              Create, update and delete tables, columns and constraints from your server. Needs a secret key that can change tables and fields, or a role that can
              (Roles & rules). {managementOn ? '' : 'Turning it on asks first: deleting a table or column through the API also deletes its data.'}
              {managementOn && management?.enabled_at ? `On since ${formatDate(management.enabled_at)}${management.enabled_by_name ? `, turned on by ${management.enabled_by_name}` : ''}.` : ''}
              {managementOn && <span className="block text-warning-700">Deleting a table or column through the API also deletes its data.</span>}
            </>
          }
        >
          <Toggle
            checked={managementOn}
            onChange={(on) => (on ? setConfirming('base_management') : void setFeature('base_management', 'Base management', false))}
            label="Base management API"
            disabled={!api || update.isPending}
          />
        </SettingRow>
        {/* App users exist only with app login; a server without the feature sends no user_management */}
        {users && (appLoginOn || usersOn) && (
          <SettingRow
            label="User management API"
            hint={
              <>
                Add and list app users, change their roles and block them from your server. Needs a secret key that can manage app users, or a role that can (Roles &
                rules). {usersOn ? '' : `Turning it on asks first: blocking a user works on every base of ${status.workspace_title}.`}
                {usersOn && users.enabled_at ? `On since ${formatDate(users.enabled_at)}${users.enabled_by_name ? `, turned on by ${users.enabled_by_name}` : ''}.` : ''}
                {usersOn && <span className="block text-warning-700">Blocking a user works on every base of {status.workspace_title}, not only this one.</span>}
              </>
            }
          >
            <Toggle
              checked={usersOn}
              onChange={(on) => (on ? setConfirming('user_management') : void setFeature('user_management', 'User management', false))}
              label="User management API"
              disabled={update.isPending}
            />
          </SettingRow>
        )}
      </div>
      <ConfirmModal
        isOpen={confirming === 'base_management'}
        title="Turn on the Base management API?"
        message="Servers with a secret key that can change tables, and users whose role can, can then create, change and delete tables. Deleting a table or column also deletes its data."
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
        message={`Servers with a secret key that can manage app users, and users whose role can, can then add, change and block them. Blocking a user works on every base of ${status.workspace_title}.`}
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

// A row of the Base API card: its name on the left
const AddressRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-wrap items-center gap-3 py-3 border-t">
    <span className="w-[72px] shrink-0 text-sm text-secondary">{label}</span>
    <div className="flex-[1_1_225px] min-w-0 flex flex-wrap items-center gap-2">{children}</div>
  </div>
);

const Checklist: React.FC<{ items: ChecklistItem[]; onSync: () => void; syncing: boolean }> = ({ items, onSync, syncing }) => {
  const navigate = useNavigate();
  const { workspaceId, baseId } = useParams();
  const done = items.filter((i) => i.done).length;
  return (
    <Card title="Setup checklist" actions={<span className="text-sm text-gray-600">{`${done} of ${items.length} done`}</span>}>
      <div className="h-1.5 w-full rounded-full bg-gray-200 overflow-hidden" aria-hidden>
        <div className="h-full rounded-full bg-brand-700 transition-all" style={{ width: `${(done / Math.max(items.length, 1)) * 100}%` }} />
      </div>
      <ol className="flex flex-col">
        {items.map((item) => {
          const step = STEPS[item.key];
          return (
            <li key={item.key} className="flex items-center gap-3.5 py-3.5 border-t">
              {item.done ? (
                <Tick label="Done" />
              ) : item.pending ? (
                <AlertTriangle aria-label="Pending" className="w-6 h-6 p-0.5 text-warning-500 shrink-0" />
              ) : (
                <span role="img" aria-label="To do" className="w-[19px] h-[19px] rounded-full border-2 border-gray-400 shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-primary">{step?.title ?? item.key}</span>
                  {item.pending && <Badge tone="amber">Pending</Badge>}
                </span>
                <p className="text-sm text-gray-600">{item.detail}</p>
              </div>
              {item.pending ? (
                <Button variant="primary" busy={syncing} icon={<RefreshCw className="w-4 h-4" />} onClick={onSync}>
                  Sync now
                </Button>
              ) : (
                !item.done &&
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

const Warnings: React.FC<{ status: AppAuthStatus; noRules: boolean; onSync: () => void; syncing: boolean }> = ({ status, noRules, onSync, syncing }) => {
  const navigate = useNavigate();
  return (
    <section aria-labelledby="warn-title" className="flex flex-col gap-3">
      <h2 id="warn-title" className={HEADING}>Check before going live</h2>
      {noRules && (
        <Note action={<Button onClick={() => navigate(`/workspace/${status.workspace_id}/base/${status.base_id}/developer/rules`)}>Set rules</Button>}>
          No role may read any table yet: app users see nothing until you set rules.
        </Note>
      )}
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
};

const ConnectCard: React.FC<{ status: AppAuthStatus }> = ({ status }) => {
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
    <Card
      title="Connect your app"
      intro={
        status.public_key
          ? 'Already filled in with this base’s address and its public key. The public key is safe to ship in your app.'
          : 'Filled in with this base’s address. Add a public key from API keys.'
      }
    >
      <pre className="min-w-0 overflow-x-auto rounded-xl bg-[#181D27] pl-5 pr-[39px] py-4 font-mono text-[#EDEDED]">
        <code className="font-mono">{snippet}</code>
      </pre>
      <div className="flex flex-wrap items-center gap-3">
        <CopyButton text={snippet} withText />
        <Button icon={<BookOpen className="w-4 h-4" />} onClick={() => navigate(`/workspace/${workspaceId}/base/${status.base_id}/developer/docs?tab=sdk`)}>
          SDK documentation
        </Button>
      </div>
    </Card>
  );
};

export default OverviewScreen;
