// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { useSwitchWorkspaceAppAuth, useWorkspaceLoginSettings, useWorkspaceRoleMutations, useWorkspaceRoles } from '../../../hooks/useDeveloper';
import type { WorkspaceAppAuth } from '../../../types/developer';
import { Badge, Button, Card, CardHead, Columns, ConfirmModal, Note, Screen, bleedTableClass, linkClass, tableCardClass, type Tone } from './ui';

const LOGIN: Record<string, { label: string; tone: Tone }> = {
  on: { label: 'On', tone: 'green' },
  enabling: { label: 'Turning on', tone: 'blue' },
  failed: { label: 'Failed', tone: 'red' },
  off: { label: 'Off', tone: 'gray' },
};
const loginOf = (state: string) => LOGIN[state] ?? LOGIN.off;

// Workspace Developer › Overview: the workspace's app login, each base's API and app login, and the shared parts
const WorkspaceOverviewScreen: React.FC<{ workspaceId: string; status: WorkspaceAppAuth }> = ({ workspaceId, status }) => {
  const navigate = useNavigate();
  const toast = useToast();
  const on = status.state === 'on';
  const { data: roles } = useWorkspaceRoles(on ? workspaceId : '');
  const { data: login } = useWorkspaceLoginSettings(on ? workspaceId : '');
  const { sync } = useWorkspaceRoleMutations(workspaceId);
  const missing = (roles?.roles ?? []).filter((r) => r.missing.length > 0);
  const dev = `/workspace/${workspaceId}/developer`;

  return (
    <Screen
      title="Overview"
      intro={`App users of ${status.workspace_title} have one account, one list of roles and one set of login settings for every base. Each base keeps its own API, keys and rules.`}
    >
      {!status.configured && <Note>This server has no login service, so app login can’t be turned on. Bases can still turn their API on.</Note>}
      {status.configured && <AppLoginCard workspaceId={workspaceId} status={status} />}

      <section className={tableCardClass}>
        <CardHead title="Bases" intro="Open a base’s Developer for its API keys, rules, logs and storage." className="px-6 pt-6 pb-4" />
        <div className="overflow-x-auto">
          <table className={`${bleedTableClass} min-w-[480px]`}>
            <thead>
              <tr>
                <th className="w-2/5">Base</th>
                <th className="w-1/5">API</th>
                <th className="w-1/5">App login</th>
                <th className="w-1/5" aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {status.bases.map((b) => (
                <tr key={b.base_id}>
                  <td className="font-medium">{b.title}</td>
                  <td>
                    <Badge tone={b.api_on ? 'green' : 'gray'}>{b.api_on ? 'On' : 'Off'}</Badge>
                  </td>
                  <td>
                    <Badge tone={loginOf(b.app_login).tone}>{loginOf(b.app_login).label}</Badge>
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      className={`${linkClass} inline-flex items-center gap-1`}
                      onClick={() => navigate(`/workspace/${workspaceId}/base/${b.base_id}/developer`)}
                    >
                      Open <ArrowRight className="w-[11px] h-[11px]" />
                    </button>
                  </td>
                </tr>
              ))}
              {status.bases.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-secondary">
                    This workspace has no bases yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {on && (
        <Columns>
          <Card
            title="Roles"
            intro="One list for every base. A role reaches every app; each base’s rules set what it may do there."
            actions={<Button onClick={() => navigate(`${dev}/rules`)}>Roles & rules</Button>}
          >
            <p className="text-sm text-secondary">
              {roles ? `${roles.roles.length} role${roles.roles.length === 1 ? '' : 's'}` : '…'}
              {roles && roles.roles.length > 0 && `: ${roles.roles.map((r) => r.name).join(', ')}`}
            </p>
            {missing.length > 0 && (
              <Note
                action={
                  <Button
                    busy={sync.isPending}
                    onClick={() => sync.mutate(undefined, { onSuccess: () => toast.success('Roles added where missing'), onError: (e) => toast.error((e as Error).message) })}
                  >
                    Sync
                  </Button>
                }
              >
                {missing.map((r) => r.name).join(', ')} {missing.length === 1 ? 'is' : 'are'} missing in some apps.
              </Note>
            )}
          </Card>
          <Card
            title="Settings moved from each base"
            intro="Allowed origins, default roles, and whether Anonymous’ rules apply to signed-in users."
            actions={<Button onClick={() => navigate(`${dev}/login`)}>Login settings</Button>}
          >
            {login &&
              (login.shared_saved ? (
                <p className="text-sm text-secondary">Set for every base of the workspace.</p>
              ) : (
                <p className="text-sm text-warning-700">Not saved for the workspace yet: each base still uses its own. Save them on Login settings.</p>
              ))}
          </Card>
        </Columns>
      )}
    </Screen>
  );
};

// The workspace's switch: on makes its realm in the login service, with no apps yet. Each base then turns its API
// on, which adds the base's app. Off stops sign-in and every base API of the workspace, secret keys included.
const AppLoginCard: React.FC<{ workspaceId: string; status: WorkspaceAppAuth }> = ({ workspaceId, status }) => {
  const toast = useToast();
  const sw = useSwitchWorkspaceAppAuth(workspaceId);
  const [confirmOff, setConfirmOff] = useState(false);
  const state = sw.isPending && sw.variables ? 'enabling' : status.state;
  const on = state === 'on';
  const basesOn = status.bases.filter((b) => b.api_on).length;

  const turn = (value: boolean) => {
    setConfirmOff(false);
    sw.mutate(value, {
      onSuccess: () => toast.success(value ? `App login is on for ${status.workspace_title}` : `App login is off for ${status.workspace_title}`),
      onError: (e) => toast.error((e as Error).message),
    });
  };

  return (
    <Card
      title={
        <>
          App login <Badge tone={loginOf(state).tone}>{loginOf(state).label}</Badge>
        </>
      }
      intro={
        on
          ? `App users of ${status.workspace_title} can sign in. Turn on the API in each base that your apps use.`
          : `Turn it on first: it sets up sign-in for ${status.workspace_title}, with no apps yet. Then turn on the API in each base your apps use; each base becomes an app.`
      }
      actions={
        on ? (
          <Button busy={sw.isPending} onClick={() => setConfirmOff(true)}>
            Turn off
          </Button>
        ) : (
          <Button variant="primary" busy={sw.isPending} onClick={() => turn(true)}>
            {state === 'failed' ? 'Try again' : 'Turn on app login'}
          </Button>
        )
      }
    >
      {state === 'failed' && <Note>App login could not be set up: {status.last_error || 'the login service could not be reached'}.</Note>}
      {state === 'off' && basesOn > 0 && (
        <Note>
          {basesOn === 1 ? '1 base has its API on, but it' : `${basesOn} bases have their API on, but they`} refuse every request while app login is off,
          secret keys included.
        </Note>
      )}
      {!on && <p className="text-sm text-gray-600">Next: Login settings, Roles & rules, App users and Test as user unlock in the menu.</p>}
      {on && status.realm_id && (
        <p className="text-sm text-secondary">
          Login ID <code className="font-mono text-primary">{status.realm_id}</code>
        </p>
      )}
      <ConfirmModal
        isOpen={confirmOff}
        title={`Turn off app login for ${status.workspace_title}?`}
        message="App users can’t sign in, and every base API of the workspace refuses requests, secret keys included. Users, roles, rules and settings are kept for when you turn it on again."
        confirmLabel="Turn off app login"
        onClose={() => setConfirmOff(false)}
        onConfirm={() => turn(false)}
      />
    </Card>
  );
};

export default WorkspaceOverviewScreen;
