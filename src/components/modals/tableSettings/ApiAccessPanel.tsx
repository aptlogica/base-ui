// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ExternalLink, Lock } from 'lucide-react';
import { useToast } from '../../common/Toast';
import { useAppAuthStatus, useAppRules, useSaveRules } from '../../../hooks/useDeveloper';
import { DeveloperApiError } from '../../../service/developerService';
import { useWorkspaceAccess } from '../../../hooks/useWorkspaceAccess';
import type { RuleCell } from '../../../types/developer';
import { ScopeSelect, changesOf, cellIn } from '../../../pages/developer/screens/RulesScreen';
import { Badge, Button, Card, ErrorNote, Loading, Note, SaveBar, bleedTableClass, roleLabel, tableCardClass } from '../../../pages/developer/screens/ui';

// Table settings › API access: who may read and write this table through the base API. The same rules as
// Developer › Roles & rules, one table at a time. Owners and co-owners only.
const ApiAccessPanel: React.FC<{ table: { id: string; title?: string; name?: string } }> = ({ table }) => {
  const { workspaceId, baseId = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { isAdmin } = useWorkspaceAccess(workspaceId);
  const { data: status, isLoading: statusLoading, error: statusError } = useAppAuthStatus(isAdmin ? baseId : undefined);
  const on = status?.state === 'on';
  const { data: rules, isLoading, error } = useAppRules(on ? baseId : '');
  const save = useSaveRules(baseId);
  const [draft, setDraft] = useState<Record<string, RuleCell>>({});
  const title = table.title || table.name || 'this table';
  const developer = `/workspace/${workspaceId}/base/${baseId}/developer`;

  if (!isAdmin || (statusError instanceof DeveloperApiError && statusError.status === 403)) {
    return (
      <Shell title={title}>
        <Card>
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Lock className="w-4 h-4" /> Only owners and co-owners of the workspace can see and change API access.
          </div>
        </Card>
      </Shell>
    );
  }
  if (statusLoading || (on && isLoading)) return <Loading />;
  if (statusError || error) {
    return (
      <Shell title={title}>
        <ErrorNote error={statusError || error} />
      </Shell>
    );
  }
  if (!on) {
    return (
      <Shell title={title}>
        <Card title="The API is off for this base" intro="Turn it on in the Developer section; then set who may read and write this table from your apps.">
          <div>
            <Button variant="primary" icon={<ExternalLink className="w-4 h-4" />} onClick={() => navigate(developer)}>
              Open Developer
            </Button>
          </div>
        </Card>
      </Shell>
    );
  }
  if (!rules) return null;

  // Tables are keyed by ID in the grid
  const target = rules.tables.find((t) => t.id === table.id);
  if (!target) {
    return (
      <Shell title={title}>
        <ErrorNote error={new Error('This table is not in the access rules yet. Sync on Developer › Overview.')} />
      </Shell>
    );
  }
  const locked = !target.supported || target.pending;
  const cell = (role: string) => draft[role] ?? cellIn(rules, 'table', role, target.id);
  const keyed = Object.fromEntries(Object.entries(draft).map(([role, c]) => [`table|${role}|${target.id}`, c]));
  const changes = changesOf(rules, keyed);

  const onSave = () =>
    save.mutate(changes, {
      onSuccess: () => {
        setDraft({});
        toast.success(`API access of ${title} saved`);
      },
      onError: (e) => toast.error((e as Error).message),
    });

  return (
    <Shell
      title={title}
      actions={
        <>
          <Button onClick={() => navigate(`${developer}/test`)}>Test as user</Button>
          <Button onClick={() => navigate(`${developer}/rules`)}>All tables’ rules</Button>
        </>
      }
    >
      {!target.supported && <Note tone="red">This table’s database name can’t carry access rules, so apps can’t reach it. Rename it to letters, digits and _.</Note>}
      {target.pending && <Note>This table’s rules are waiting to sync. App users get 403 on it until then; sync on Developer › Overview.</Note>}
      <section className={tableCardClass}>
        <div className="overflow-x-auto">
          <table className={`${bleedTableClass} min-w-[360px]`}>
            <thead>
              <tr>
                <th className="w-[44%]">Role</th>
                <th className="w-[28%]">Read</th>
                <th className="w-[28%]">Write</th>
              </tr>
            </thead>
            <tbody>
              {rules.roles.map((r) => {
                const c = cell(r.name);
                const pick = (action: 'read' | 'write') => (
                  <ScopeSelect
                    label={`${action === 'read' ? 'Read' : 'Write'} for ${roleLabel(r.name)}`}
                    className="block w-37.5"
                    anonymous={r.name === 'anonymous'}
                    disabled={locked}
                    value={c[action]}
                    onChange={(value) => setDraft((d) => ({ ...d, [r.name]: { ...c, [action]: value } }))}
                  />
                );
                return (
                  <tr key={r.name}>
                    <td title={r.description || undefined}>
                      <span className="font-medium text-primary">{roleLabel(r.name)}</span> {r.builtin && <Badge>Built-in</Badge>}
                    </td>
                    <td>{pick('read')}</td>
                    <td>{pick('write')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-sm text-gray-600">
        <b>All</b>: every record. <b>Own</b>: only records the user created. <b>None</b>: no access. Secret keys are not limited by these rules.
        {rules.settings.anonymous_for_signed_in ? ' Anonymous’ access also applies to signed-in users.' : ''}
      </p>
      {changes.length > 0 && (
        <SaveBar
          text={`Unsaved rules for ${title}. Saved rules apply to the next request of every app user.`}
          saveLabel="Save rules"
          busy={save.isPending}
          onSave={onSave}
          onDiscard={() => setDraft({})}
        />
      )}
    </Shell>
  );
};

const Shell: React.FC<{ title: string; actions?: React.ReactNode; children: React.ReactNode }> = ({ title, actions, children }) => (
  <div className="p-4 flex flex-col gap-4">
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex-[1_1_240px] min-w-0">
        <h2 className="text-sm font-semibold text-primary">API access</h2>
        <p className="text-sm text-secondary">Who may read and write {title} from your apps, through the base API.</p>
      </div>
      {actions}
    </div>
    {children}
  </div>
);

export default ApiAccessPanel;
