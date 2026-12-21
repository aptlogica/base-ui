// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { useWorkspaceLoginSettings, useWorkspaceRoleMutations, useWorkspaceRoles } from '../../../hooks/useDeveloper';
import type { WorkspaceAppAuth } from '../../../types/developer';
import { Badge, Button, Card, Columns, Note, Screen, bleedTableClass, linkClass, type Tone } from './ui';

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
      {status.state === 'failed' && <Note>App login could not be set up: {status.last_error || 'the login service could not be reached'}.</Note>}
      {status.configured && status.state === 'off' && (
        <Note tone="blue">App login is off. Turn it on in a base’s Overview: the first base sets it up for the whole workspace.</Note>
      )}

      <Card title="Bases" intro="Open a base’s Developer for its API keys, rules, logs and storage.">
        <div className="-mx-6 -mb-6">
          <table className={bleedTableClass}>
            <thead>
              <tr>
                <th>Base</th>
                <th>API</th>
                <th>App login</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {status.bases.map((b) => (
                <tr key={b.base_id}>
                  <td className="font-medium text-primary">{b.title}</td>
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
                      Open <ArrowRight className="w-3.5 h-3.5" />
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
      </Card>

      {on && (
        <Columns>
          <Card
            title="Roles"
            intro="One list for every base. A role reaches every app; each base’s rules set what it may do there."
            actions={<Button onClick={() => navigate(`${dev}/rules`)}>Roles & rules</Button>}
          >
            <p className="text-sm text-primary">
              {roles ? `${roles.roles.length} role${roles.roles.length === 1 ? '' : 's'}` : '…'}
              {roles && roles.roles.length > 0 && <span className="text-secondary">: {roles.roles.map((r) => r.name).join(', ')}</span>}
            </p>
            {missing.length > 0 && (
              <div className="mt-3">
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
              </div>
            )}
          </Card>
          <Card
            title="Settings moved from each base"
            intro="Allowed origins, default roles, and whether Anonymous’ rules apply to signed-in users."
            actions={<Button onClick={() => navigate(`${dev}/login`)}>Login settings</Button>}
          >
            {login &&
              (login.shared_saved ? (
                <p className="text-sm text-primary">Set for every base of the workspace.</p>
              ) : (
                <p className="text-sm text-amber-700">Not saved for the workspace yet: each base still uses its own. Save them on Login settings.</p>
              ))}
          </Card>
        </Columns>
      )}
    </Screen>
  );
};

export default WorkspaceOverviewScreen;
