// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, FlaskConical, Info, Play, XCircle } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { useAppRules, useAppUser, useAppUsers, useTestAccess } from '../../../hooks/useDeveloper';
import type { AccessRule, AccessTestResult, AppAuthStatus } from '../../../types/developer';
import { Badge, Button, Card, Columns, Empty, ErrorNote, Field, Loading, Screen, bleedTableClass, capsClass, focusClass, inputClass, roleLabel, selectClass } from './ui';

const ANONYMOUS = 'anonymous';

const ruleText = (r: AccessRule) =>
  `${r.role ? `${roleLabel(r.role)}: ` : ''}${r.action === 'read' ? 'Read' : 'Write'} ${r.scope === 'all' ? 'all' : 'own'} rows of ${r.table}`;

// Developer › Test as user: what one app user (or Anonymous) gets on a table, decided by the login service
const TestAsUserScreen: React.FC<{ baseId: string; workspaceId: string; status: AppAuthStatus }> = ({ baseId, workspaceId, status }) => {
  const [params] = useSearchParams();
  const [subject, setSubject] = useState<string>(params.get('user') || ANONYMOUS);
  const [search, setSearch] = useState('');
  const [tableId, setTableId] = useState('');
  const [action, setAction] = useState<'read' | 'write'>('read');
  const { data: rules, isLoading: rulesLoading, error: rulesError } = useAppRules(baseId);
  const { data: users } = useAppUsers(workspaceId, baseId, { search: search.trim(), page: 1, page_size: 8 });
  const { data: chosen } = useAppUser(workspaceId, baseId, subject !== ANONYMOUS ? subject : null);
  const test = useTestAccess(baseId);
  const toast = useToast();

  const tables = (rules?.tables ?? []).filter((t) => t.supported);
  useEffect(() => {
    if (!tableId && tables.length) setTableId(tables[0].id);
  }, [tables, tableId]);

  const run = () =>
    test.mutate(
      { user_id: subject === ANONYMOUS ? '' : subject, table_id: tableId, action },
      { onError: (e) => toast.error((e as Error).message) },
    );

  return (
    <Screen
      title="Test as user"
      intro={`Check what an app user can do in ${status.base_title} before you ship. The answer comes from the login service, the same way a real request is checked.`}
    >
      {rulesError && <ErrorNote error={rulesError} />}
      {rulesLoading ? (
        <Loading />
      ) : tables.length === 0 ? (
        <Empty icon={<FlaskConical className="w-5 h-5" />} title="No tables to test">
          Add a table to this base first.
        </Empty>
      ) : (
        <Columns className="items-start">
          <Card>
                <Field label="As">
                  <select className={selectClass} value={subject} onChange={(e) => setSubject(e.target.value)}>
                    <option value={ANONYMOUS}>Anonymous (not signed in)</option>
                    {chosen && subject !== ANONYMOUS && !users?.items.some((u) => u.id === chosen.id) && <option value={chosen.id}>{chosen.email}</option>}
                    {(users?.items ?? []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.email}
                        {u.roles?.length ? ` (${u.roles.join(', ')})` : ''}
                      </option>
                    ))}
                  </select>
                </Field>
                <input aria-label="Find a user" className={inputClass} placeholder="Find a user by email…" value={search} onChange={(e) => setSearch(e.target.value)} />
                {chosen && subject !== ANONYMOUS && (
                  <p className="text-xs text-gray-600">
                    Roles on {status.base_title}: Authenticated{chosen.roles?.length ? `, ${chosen.roles.join(', ')}` : ''}
                    {rules?.settings.anonymous_for_signed_in ? ', plus Anonymous’ rules' : ''}.
                  </p>
                )}
              <Field label="Table">
                <select className={selectClass} value={tableId} onChange={(e) => setTableId(e.target.value)}>
                  {tables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                      {t.pending ? ' (pending)' : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <div role="radiogroup" aria-label="Action" className="grid grid-cols-2 gap-1 rounded-xl border p-1">
                {(['read', 'write'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={action === a}
                    onClick={() => setAction(a)}
                    className={`p-[5px] rounded-lg text-sm font-medium transition-colors ${focusClass} ${
                      action === a ? 'bg-brand-50 text-green-700' : 'text-secondary hover:bg-gray-50'
                    }`}
                  >
                    {a === 'read' ? 'Read' : 'Write'}
                  </button>
                ))}
              </div>
              <Button variant="primary" className="w-full" icon={<Play className="w-4 h-4" />} busy={test.isPending} disabled={!tableId} onClick={run}>
                Run test
              </Button>
          </Card>
          {test.data ? (
            <ResultCard result={test.data} baseId={baseId} />
          ) : (
            <Empty icon={<FlaskConical className="w-5 h-5" />} title="No test run yet">
              Choose a user, a table and an action, then run the test. The answer shows here.
            </Empty>
          )}
        </Columns>
      )}
    </Screen>
  );
};

const ResultCard: React.FC<{ result: AccessTestResult; baseId: string }> = ({ result, baseId }) => {
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  // Roles that would allow it but are not in the rules above
  const otherRoles = (result.allowed_roles ?? []).filter((r) => !result.would_allow.some((w) => w.role === r));
  const columns = result.sample?.length ? Object.keys(result.sample[0]).slice(0, 6) : [];
  return (
    <Card className={`self-start ${result.allowed ? 'border-brand-400!' : 'border-red-200!'}`}>
      <div className="flex items-start gap-3">
        {result.allowed ? <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0" /> : <XCircle className="w-6 h-6 text-red-600 shrink-0" />}
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-semibold text-primary">
            {result.allowed ? 'Allowed' : 'Denied (403)'}: {result.subject} {result.action === 'read' ? 'reading' : 'writing'} {result.table}
          </h2>
          {result.decided_by && (
            <p className="mt-1.5 text-sm text-primary">
              Decided by <Badge tone="green">{ruleText(result.decided_by)}</Badge>
              {result.via_anonymous && <span className="ml-1">(through Anonymous’ rules, which also apply to signed-in users)</span>}
            </p>
          )}
          {result.reason && <p className="mt-1 text-sm text-secondary">{result.reason}</p>}
        </div>
      </div>

      {!result.allowed && result.would_allow.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl bg-gray-50 p-4 text-sm text-primary">
          <div className="font-medium">Any of these would allow it:</div>
          <ul className="flex flex-col gap-2">
            {result.would_allow.map((r, i) => (
              <li key={i}>{ruleText(r)}</li>
            ))}
          </ul>
          {otherRoles.length > 0 && (
            <p>
              {otherRoles.length === 1 ? 'A role with such a rule' : 'Roles with such a rule'}: {otherRoles.join(', ')}
            </p>
          )}
          <Button variant="ghost" className="self-start px-0!" onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/rules`)}>
            Open Roles & rules
          </Button>
        </div>
      )}

      {result.allowed && result.action === 'read' && (
        <>
          <h3 className={capsClass}>What they would see (first rows)</h3>
          {result.sample_note && (
            <p className="flex items-start gap-2 text-sm text-secondary">
              <Info className="w-4 h-4 mt-0.5 shrink-0" />
              {result.sample_note}
            </p>
          )}
          {result.sample && result.sample.length > 0 ? (
            <div className="overflow-x-auto">
              <table className={bleedTableClass}>
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.sample.map((row, i) => (
                    <tr key={i}>
                      {columns.map((c) => (
                        <td key={c} className="max-w-[220px] truncate">
                          {formatCell(row[c])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            !result.sample_note && <p className="text-sm text-secondary">The table has no rows yet.</p>
          )}
        </>
      )}
    </Card>
  );
};

const formatCell = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export default TestAsUserScreen;
