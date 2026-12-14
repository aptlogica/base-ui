// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, FolderOpen, Lock, Pencil, Plus, ShieldCheck, Table2, Trash2 } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import DeleteConfirmModal from '../../../components/modals/DeleteConfirmModal';
import { useAppRules, useRoleMutations, useSaveRules, useSyncAppAuth } from '../../../hooks/useDeveloper';
import type { AppAuthStatus, AppRole, AppRules, RuleCell, RuleChange, RuleTarget, Scope } from '../../../types/developer';
import { Badge, Button, Card, Empty, ErrorNote, Field, Loading, Modal, Screen, SettingRow, Tabs, Toggle, inputClass, roleLabel } from './ui';

type Kind = 'table' | 'folder';
type Draft = Record<string, RuleCell>; // `${kind}|${role}|${target}` → cell

const NONE: RuleCell = { read: 'none', write: 'none' };
const draftKey = (kind: Kind, role: string, target: string) => `${kind}|${role}|${target}`;

export const cellIn = (rules: AppRules, kind: Kind, role: string, target: string): RuleCell =>
  (kind === 'table' ? rules.cells : rules.folder)?.[role]?.[target] ?? NONE;

/** The cell changes of a draft against the saved grid, as the PUT app-rules body wants them */
export const changesOf = (rules: AppRules, draft: Draft): RuleChange[] =>
  Object.entries(draft).flatMap(([key, cell]) => {
    const [kind, role, target] = key.split('|') as [Kind, string, string];
    const saved = cellIn(rules, kind, role, target);
    if (saved.read === cell.read && saved.write === cell.write) return [];
    return [{ role, kind, target, read: cell.read, write: cell.write }];
  });

// Developer › Roles & rules: who may read and write each table (Tables) and each storage folder (Storage)
const RulesScreen: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const { data: rules, isLoading, error, refetch } = useAppRules(baseId);
  const save = useSaveRules(baseId);
  const roles = useRoleMutations(baseId);
  const sync = useSyncAppAuth(baseId);
  const toast = useToast();
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Kind>(params.get('tab') === 'folder' ? 'folder' : 'table');
  const [draft, setDraft] = useState<Draft>({});
  const [roleModal, setRoleModal] = useState<{ role?: AppRole } | null>(null);
  const [deleting, setDeleting] = useState<AppRole | null>(null);

  const changes = useMemo(() => (rules ? changesOf(rules, draft) : []), [rules, draft]);

  const setCell = (kind: Kind, role: string, target: string, cell: RuleCell) => setDraft((d) => ({ ...d, [draftKey(kind, role, target)]: cell }));
  const cell = (kind: Kind, role: string, target: string) => draft[draftKey(kind, role, target)] ?? (rules ? cellIn(rules, kind, role, target) : NONE);

  const onSave = () =>
    save.mutate(changes, {
      onSuccess: () => {
        setDraft({});
        toast.success(`${changes.length} rule${changes.length === 1 ? '' : 's'} saved`);
      },
      onError: (e) => toast.error((e as Error).message),
    });

  const setSetting = (req: Parameters<typeof roles.settings.mutate>[0], ok: string) =>
    roles.settings.mutate(req, { onSuccess: () => toast.success(ok), onError: (e) => toast.error((e as Error).message) });

  const confirmDelete = () => {
    const role = deleting;
    setDeleting(null);
    if (!role) return;
    roles.remove.mutate(role.name, {
      onSuccess: () => {
        setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k.split('|')[1] !== role.name)));
        toast.success(`Role ${role.name} deleted`);
      },
      onError: (e) => toast.error((e as Error).message),
    });
  };

  const pending = rules ? [...rules.tables, ...rules.folders].filter((t) => t.pending) : [];

  return (
    <Screen
      wide
      title="Roles & rules"
      intro="Give roles access to tables and storage folders. A table no role may read stays locked for app users; secret keys are not limited by rules."
      actions={
        <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setRoleModal({})}>
          New role
        </Button>
      }
    >
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {isLoading || !rules ? (
        !error && <Loading />
      ) : (
        <>
          <RolesCard
            rules={rules}
            busy={roles.settings.isPending}
            onEdit={(role) => setRoleModal({ role })}
            onDelete={setDeleting}
            onDefault={(role, on) => {
              const next = on ? [...rules.settings.default_roles, role] : rules.settings.default_roles.filter((r) => r !== role);
              setSetting({ default_roles: next }, on ? `New users get ${role}` : `New users no longer get ${role}`);
            }}
            onAnonymous={(on) =>
              setSetting(
                { anonymous_for_signed_in: on },
                on ? 'Signed-in users also get Anonymous’ rules' : 'Signed-in users get only their own roles’ rules',
              )
            }
            onUsers={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/users`)}
          />

          {pending.length > 0 && (
            <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm text-amber-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="flex-1">
                {pending.map((p) => p.title).join(', ')} {pending.length === 1 ? 'is' : 'are'} waiting to sync with the login service. Its rules can be changed once it is in step.
              </span>
              <Button
                busy={sync.isPending}
                onClick={() =>
                  sync.mutate(undefined, {
                    onSuccess: () => void refetch(),
                    onError: (e) => toast.error((e as Error).message),
                  })
                }
              >
                Sync now
              </Button>
            </div>
          )}

          <Card>
            <Tabs<Kind>
              tabs={[
                { key: 'table', label: `Tables (${rules.tables.length})` },
                { key: 'folder', label: `Storage folders (${rules.folders.length})` },
              ]}
              value={tab}
              onChange={setTab}
            />
            <div className="mt-4">
              {tab === 'folder' && rules.folders.length === 0 ? (
                <Empty icon={<FolderOpen className="w-5 h-5" />} title="No storage folders">
                  Add folders on{' '}
                  <button type="button" className="font-medium text-green-700 hover:underline" onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/storage`)}>
                    Storage API
                  </button>
                  , then set who may download and upload files here.
                </Empty>
              ) : (
                <RuleGrid
                  kind={tab}
                  roles={rules.roles}
                  targets={tab === 'table' ? rules.tables : rules.folders}
                  cell={(role, target) => cell(tab, role, target)}
                  changed={(role, target) => !!draft[draftKey(tab, role, target)] && changes.some((c) => c.kind === tab && c.role === role && c.target === target)}
                  onCell={(role, target, c) => setCell(tab, role, target, c)}
                />
              )}
            </div>
            <Legend kind={tab} />
          </Card>

          {changes.length > 0 && (
            <div className="sticky bottom-4 flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-lg">
              <span className="flex-1 text-sm text-primary">
                {changes.length} unsaved rule{changes.length === 1 ? '' : 's'}. Saved rules apply to the next request of every app user of {status.base_title}.
              </span>
              <Button onClick={() => setDraft({})}>Discard</Button>
              <Button variant="primary" busy={save.isPending} onClick={onSave}>
                Save rules
              </Button>
            </div>
          )}
        </>
      )}

      {roleModal && <RoleModal baseId={baseId} role={roleModal.role} onClose={() => setRoleModal(null)} />}
      <DeleteConfirmModal
        isOpen={!!deleting}
        title={`Delete role ${deleting?.name ?? ''}?`}
        message="Users who have this role lose the access it gives, on their next request. Its rules are deleted too."
        confirmLabel="Delete role"
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </Screen>
  );
};

const RolesCard: React.FC<{
  rules: AppRules;
  busy: boolean;
  onEdit: (r: AppRole) => void;
  onDelete: (r: AppRole) => void;
  onDefault: (role: string, on: boolean) => void;
  onAnonymous: (on: boolean) => void;
  onUsers: () => void;
}> = ({ rules, busy, onEdit, onDelete, onDefault, onAnonymous, onUsers }) => (
  <Card
    title="Roles"
    intro={
      <>
        Anonymous is anyone with the public key who isn’t signed in. Authenticated is every signed-in user. Give custom roles to users on{' '}
        <button type="button" className="font-medium text-green-700 hover:underline" onClick={onUsers}>
          App users
        </button>
        .
      </>
    }
  >
    <ul className="divide-y">
      {rules.roles.map((r) => (
        <li key={r.name} className="flex items-center gap-3 py-2.5">
          <ShieldCheck className={`w-4 h-4 shrink-0 ${r.builtin ? 'text-gray-400' : 'text-green-600'}`} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-primary">{roleLabel(r.name)}</span>
              {r.builtin && <Badge>Built-in</Badge>}
              {r.default && <Badge tone="green">Given to new users</Badge>}
            </div>
            <div className="text-xs text-secondary truncate">
              {r.description || (r.builtin ? '' : 'No description')}
              {r.description || !r.builtin ? ' · ' : ''}
              {r.rules} rule{r.rules === 1 ? '' : 's'}
            </div>
          </div>
          {!r.builtin && (
            <>
              <label className="flex items-center gap-2 text-xs text-secondary mr-2" title="Every user who signs up on this base gets this role">
                <input type="checkbox" disabled={busy} checked={r.default} onChange={(e) => onDefault(r.name, e.target.checked)} />
                New users get it
              </label>
              <button type="button" aria-label={`Edit ${r.name}`} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100" onClick={() => onEdit(r)}>
                <Pencil className="w-4 h-4" />
              </button>
              <button type="button" aria-label={`Delete ${r.name}`} className="p-1.5 rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600" onClick={() => onDelete(r)}>
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </li>
      ))}
    </ul>
    <div className="mt-3 border-t pt-1">
      <SettingRow
        label="Anonymous rules also apply to signed-in users"
        hint="On: a signed-in user can do everything Anonymous can, plus what their roles give. Off: only their roles count."
      >
        <Toggle label="Anonymous rules also apply to signed-in users" disabled={busy} checked={rules.settings.anonymous_for_signed_in} onChange={onAnonymous} />
      </SettingRow>
    </div>
  </Card>
);

const SCOPE_LOOK: Record<Scope, string> = {
  all: 'bg-green-50 text-green-800 border-green-200',
  own: 'bg-blue-50 text-blue-800 border-blue-200',
  none: 'bg-card text-gray-500',
};

const ScopeSelect: React.FC<{ value: Scope; onChange: (v: Scope) => void; anonymous: boolean; disabled?: boolean; label: string }> = ({
  value,
  onChange,
  anonymous,
  disabled,
  label,
}) => (
  <select
    aria-label={label}
    disabled={disabled}
    value={value}
    onChange={(e) => onChange(e.target.value as Scope)}
    className={`h-7 rounded-md border px-1.5 text-xs font-medium disabled:opacity-50 ${SCOPE_LOOK[value]}`}
  >
    <option value="none">None</option>
    {!anonymous && <option value="own">Own</option>}
    <option value="all">All</option>
  </select>
);

/** Rows: tables or folders; columns: roles; each cell a Read and a Write scope */
export const RuleGrid: React.FC<{
  kind: Kind;
  roles: AppRole[];
  targets: RuleTarget[];
  cell: (role: string, target: string) => RuleCell;
  changed: (role: string, target: string) => boolean;
  onCell: (role: string, target: string, c: RuleCell) => void;
}> = ({ kind, roles, targets, cell, changed, onCell }) => {
  const [read, write] = kind === 'table' ? ['Read', 'Write'] : ['Download', 'Upload'];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-separate border-spacing-0">
        <thead>
          <tr>
            <th className="sticky left-0 bg-card text-left px-2 py-2 text-xs uppercase tracking-wide text-gray-500 font-semibold min-w-[180px]">
              {kind === 'table' ? 'Table' : 'Folder'}
            </th>
            {roles.map((r) => (
              <th key={r.name} className="px-2 py-2 text-left text-xs font-semibold text-gray-700 whitespace-nowrap">
                {roleLabel(r.name)}
                <div className="font-normal text-gray-500">
                  {read} · {write}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {targets.map((t) => {
            const locked = !t.supported || t.pending;
            return (
              <tr key={t.id}>
                <td className="sticky left-0 bg-card border-t px-2 py-2">
                  <div className="flex items-center gap-2">
                    {kind === 'table' ? <Table2 className="w-4 h-4 text-gray-400" /> : <FolderOpen className="w-4 h-4 text-gray-400" />}
                    <span className="font-medium text-primary truncate">{kind === 'folder' ? `${t.title}/` : t.title}</span>
                    {!t.supported && (
                      <span title="Its database name can’t carry access rules. Rename the table to letters, digits and _.">
                        <Badge tone="red">
                          <Lock className="w-3 h-3 mr-1" />
                          Unsupported name
                        </Badge>
                      </span>
                    )}
                    {t.pending && <Badge tone="amber">Pending</Badge>}
                  </div>
                </td>
                {roles.map((r) => {
                  const c = cell(r.name, t.id);
                  const anonymous = r.name === 'anonymous';
                  return (
                    <td key={r.name} className={`border-t px-2 py-2 whitespace-nowrap ${changed(r.name, t.id) ? 'bg-amber-50/70' : ''}`}>
                      <span className="inline-flex items-center gap-1">
                        <ScopeSelect
                          label={`${read} for ${r.name} on ${t.title}`}
                          value={c.read}
                          anonymous={anonymous}
                          disabled={locked}
                          onChange={(v) => onCell(r.name, t.id, { ...c, read: v })}
                        />
                        <ScopeSelect
                          label={`${write} for ${r.name} on ${t.title}`}
                          value={c.write}
                          anonymous={anonymous}
                          disabled={locked}
                          onChange={(v) => onCell(r.name, t.id, { ...c, write: v })}
                        />
                      </span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const Legend: React.FC<{ kind: Kind }> = ({ kind }) => (
  <p className="mt-4 text-xs text-secondary">
    <b>All</b>: every {kind === 'table' ? 'record' : 'file'}. <b>Own</b>: only {kind === 'table' ? 'records' : 'files'} the user created
    {kind === 'table' ? ' (write: create, and change or delete their own)' : ''}. <b>None</b>: no access. Anonymous has no own{' '}
    {kind === 'table' ? 'records' : 'files'}.
  </p>
);

const RoleModal: React.FC<{ baseId: string; role?: AppRole; onClose: () => void }> = ({ baseId, role, onClose }) => {
  const { create, update } = useRoleMutations(baseId);
  const toast = useToast();
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const nameError =
    name && (name.includes(':') || name.length > 40 || /^(anonymous|authenticated)$/i.test(name) || name.startsWith('default-roles-'))
      ? 'Up to 40 characters, no “:”, and not a built-in role name.'
      : undefined;
  const busy = create.isPending || update.isPending;
  const submit = () => {
    const opts = {
      onSuccess: () => {
        toast.success(role ? 'Role saved' : `Role ${name} added`);
        onClose();
      },
      onError: (e: unknown) => toast.error((e as Error).message),
    };
    if (role) update.mutate({ role: role.name, name: name !== role.name ? name : undefined, description }, opts);
    else create.mutate({ name: name.trim(), description: description.trim() || undefined }, opts);
  };
  return (
    <Modal
      open
      title={role ? `Edit ${role.name}` : 'New role'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={busy} disabled={!name.trim() || !!nameError} onClick={submit}>
            {role ? 'Save' : 'Add role'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Name" hint={role ? 'Renaming keeps the role’s rules and users.' : 'e.g. editor, manager, customer'} error={nameError}>
          <input autoFocus className={inputClass} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description">
          <input className={inputClass} value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
};

export default RulesScreen;
