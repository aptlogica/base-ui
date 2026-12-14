// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ExternalLink, FlaskConical, Globe, Lock } from 'lucide-react';
import { useToast } from '../../common/Toast';
import { useAppAuthStatus, useAppRules, useSaveRules } from '../../../hooks/useDeveloper';
import { DeveloperApiError } from '../../../service/developerService';
import { useWorkspaceAccess } from '../../../hooks/useWorkspaceAccess';
import type { RuleCell, Scope } from '../../../types/developer';
import { changesOf, cellIn } from '../../../pages/developer/screens/RulesScreen';
import { Badge, Button, Card, ErrorNote, Loading, roleLabel } from '../../../pages/developer/screens/ui';

const SCOPES: { value: Scope; label: string }[] = [
  { value: 'none', label: 'No access' },
  { value: 'own', label: 'Own rows' },
  { value: 'all', label: 'All rows' },
];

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
          <Button variant="primary" icon={<ExternalLink className="w-4 h-4" />} onClick={() => navigate(developer)}>
            Open Developer
          </Button>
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
    <Shell title={title}>
      {!target.supported && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          This table’s database name can’t carry access rules, so apps can’t reach it. Rename it to letters, digits and _.
        </div>
      )}
      {target.pending && (
        <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          This table’s rules are waiting to sync. App users get 403 on it until then; sync on Developer › Overview.
        </div>
      )}
      <Card className="p-0! overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="px-4 py-2.5 font-semibold">Role</th>
              <th className="px-4 py-2.5 font-semibold">Read</th>
              <th className="px-4 py-2.5 font-semibold">Write</th>
            </tr>
          </thead>
          <tbody>
            {rules.roles.map((r) => {
              const c = cell(r.name);
              const anonymous = r.name === 'anonymous';
              const pick = (action: 'read' | 'write') => (
                <select
                  aria-label={`${action} for ${r.name}`}
                  disabled={locked}
                  value={c[action]}
                  onChange={(e) => setDraft((d) => ({ ...d, [r.name]: { ...c, [action]: e.target.value as Scope } }))}
                  className="h-8 rounded-lg border bg-card px-2 text-sm disabled:opacity-50"
                >
                  {SCOPES.filter((s) => !(anonymous && s.value === 'own')).map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              );
              return (
                <tr key={r.name} className="border-t">
                  <td className="px-4 py-3">
                    <span className="font-medium text-primary">{roleLabel(r.name)}</span> {r.builtin && <Badge>Built-in</Badge>}
                    {r.description && <div className="text-xs text-secondary">{r.description}</div>}
                  </td>
                  <td className="px-4 py-3">{pick('read')}</td>
                  <td className="px-4 py-3">{pick('write')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-secondary">
        Own rows: only rows the user created. Secret keys are not limited by these rules.
        {rules.settings.anonymous_for_signed_in ? ' Anonymous’ access also applies to signed-in users.' : ''}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="primary" busy={save.isPending} disabled={!changes.length} onClick={onSave}>
          Save access
        </Button>
        {changes.length > 0 && <Button onClick={() => setDraft({})}>Discard</Button>}
        <span className="flex-1" />
        <Button variant="ghost" icon={<FlaskConical className="w-4 h-4" />} onClick={() => navigate(`${developer}/test`)}>
          Test as user
        </Button>
        <Button variant="ghost" icon={<ExternalLink className="w-4 h-4" />} onClick={() => navigate(`${developer}/rules`)}>
          All tables’ rules
        </Button>
      </div>
    </Shell>
  );
};

const Shell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="max-w-[820px] mx-auto px-8 py-8 flex flex-col gap-4">
    <div>
      <h2 className="text-xl font-semibold text-primary flex items-center gap-2">
        <Globe className="w-5 h-5 text-green-600" /> API access
      </h2>
      <p className="mt-1 text-sm text-secondary">Who may read and write {title} from your apps, through the base API.</p>
    </div>
    {children}
  </div>
);

export default ApiAccessPanel;
