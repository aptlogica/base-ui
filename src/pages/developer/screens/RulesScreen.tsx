// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, FolderOpen, Lock, MoreHorizontal, Pencil, Plus, Search, ShieldCheck, Table2, Trash2, UserRound, UserRoundCheck } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { useBaseApi } from '../../../components/platform/useBaseApi';
import {
  useAppRules,
  useGiveRole,
  useLoginSettings,
  useRoleMembers,
  useRoleMutations,
  useSaveRules,
  useSaveWorkspaceLoginSettings,
  useSyncAppAuth,
  type RoleMembers,
} from '../../../hooks/useDeveloper';
import type { AppAuthStatus, AppRole, AppRules, AppUser, RuleCell, RuleChange, RuleTarget, Scope, UpdateBaseLoginSettings } from '../../../types/developer';
import {
  Badge,
  Button,
  ConfirmModal,
  Empty,
  ErrorNote,
  Field,
  Loading,
  Modal,
  Note,
  SaveBar,
  Screen,
  Tabs,
  Toggle,
  checkboxClass,
  inputClass,
  linkClass,
  roleLabel,
  scrollbarClass,
} from './ui';

type Kind = 'table' | 'folder';
type Tab = Kind | 'management';
/** What a role can manage: app users, or tables and fields */
type Right = 'manage_users' | 'manage_base';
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

const isCustom = (r: AppRole) => !r.builtin;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const hasAccess = (c: RuleCell) => c.read !== 'none' || c.write !== 'none';
const personName = (u: AppUser) => [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email;

/** The role open first: the one new users get, else the first custom role, else the first built-in one */
const firstRole = (roles: AppRole[]) => roles.find((r) => r.default) ?? roles.find(isCustom) ?? roles[0];

const RIGHTS: Record<Right, { label: string; api: string; what: string; hint: string; warning: (workspace: string) => string }> = {
  manage_users: {
    label: 'User management',
    api: 'User management API',
    what: 'app users',
    hint: 'Invite and list this base’s app users, change their roles and block them. Never a role that allows more than their own.',
    warning: (workspace) =>
      `Everyone with this role will see the names and emails of this base’s app users, and can invite people, change roles up to what their own allow, and block users. A block works on every base of ${workspace}.`,
  },
  manage_base: {
    label: 'Base management',
    api: 'Base management API',
    what: 'tables and fields',
    hint: 'Create, change and delete tables and fields. Records stay with the rules under Tables.',
    warning: () =>
      'Everyone with this role can create, change and delete any table and field of this base. Deleting a table deletes its records, and this can’t be undone. With a lookup field they can also show values of tables their rules don’t open. Give it only to people you trust with the whole base.',
  },
};

// Developer › Roles & rules: pick a role on the left, set what it may do with each table and storage folder, and what
// it can manage, on the right
const RulesScreen: React.FC<{ baseId: string; workspaceId: string; status: AppAuthStatus }> = ({ baseId, workspaceId, status }) => {
  const { data: rules, isLoading, error, refetch } = useAppRules(baseId);
  const { data: members } = useRoleMembers(workspaceId, baseId);
  const save = useSaveRules(baseId);
  const roles = useRoleMutations(baseId);
  const sync = useSyncAppAuth(baseId);
  // Once the workspace saved default roles and the Anonymous setting for every base, they are changed there
  const { data: login } = useLoginSettings(baseId);
  const sharedSaved = !!login?.workspace.shared_saved;
  const saveWs = useSaveWorkspaceLoginSettings(workspaceId);
  const settingBusy = roles.settings.isPending || saveWs.isPending;
  const everyBase = sharedSaved ? ' This applies to every base of the workspace.' : '';
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(
    params.get('tab') === 'management' ? 'management' : params.get('tab') === 'folder' || params.get('kind') === 'folder' ? 'folder' : 'table',
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [roleModal, setRoleModal] = useState<{ role?: AppRole } | null>(null);
  const [deleting, setDeleting] = useState<AppRole | null>(null);
  const [giving, setGiving] = useState<AppRole | null>(null);
  const [allowing, setAllowing] = useState<{ role: AppRole; right: Right } | null>(null);
  const { data: api } = useBaseApi(baseId);
  const off: Record<Right, boolean> = {
    manage_users: api?.settings?.user_management?.enabled === false,
    manage_base: api?.settings?.base_management?.enabled === false,
  };

  const changes = useMemo(() => (rules ? changesOf(rules, draft) : []), [rules, draft]);
  const role = rules && (rules.roles.find((r) => r.name === picked) ?? firstRole(rules.roles));
  const developer = `/workspace/${workspaceId}/base/${baseId}/developer`;

  const cell = (kind: Kind, roleName: string, target: string) => draft[draftKey(kind, roleName, target)] ?? (rules ? cellIn(rules, kind, roleName, target) : NONE);
  const setCells = (kind: Kind, roleName: string, targets: string[], part: Partial<RuleCell>) =>
    setDraft((d) => ({ ...d, ...Object.fromEntries(targets.map((t) => [draftKey(kind, roleName, t), { ...cell(kind, roleName, t), ...part }])) }));

  const onSave = () =>
    save.mutate(changes, {
      onSuccess: () => {
        setDraft({});
        toast.success(`${plural(changes.length, 'rule')} saved`);
      },
      onError: (e) => toast.error((e as Error).message),
    });

  const setSetting = (req: UpdateBaseLoginSettings, ok: string) => {
    const done = { onSuccess: () => toast.success(ok), onError: (e: unknown) => toast.error((e as Error).message) };
    if (sharedSaved) saveWs.mutate({ default_roles: req.default_roles, anonymous_for_signed_in: req.anonymous_for_signed_in }, done);
    else roles.settings.mutate(req, done);
  };

  const setDefault = (name: string, on: boolean) => {
    const current = rules?.settings.default_roles ?? [];
    setSetting({ default_roles: on ? [...current, name] : current.filter((r) => r !== name) }, on ? `New users get ${name}` : `New users no longer get ${name}`);
  };

  const setRight = (name: string, right: Right, on: boolean) =>
    roles.manage.mutate(
      { role: name, right, on },
      {
        onSuccess: () => toast.success(`${name} can ${on ? '' : 'no longer '}manage ${RIGHTS[right].what}`),
        onError: (e) => toast.error((e as Error).message),
      },
    );

  // A new or renamed role opens; unsaved rules follow a renamed one
  const onRoleSaved = (name: string, before?: string) => {
    setPicked(name);
    if (!before || before === name) return;
    setDraft((d) =>
      Object.fromEntries(
        Object.entries(d).map(([key, c]) => {
          const [kind, r, target] = key.split('|') as [Kind, string, string];
          return [draftKey(kind, r === before ? name : r, target), c];
        }),
      ),
    );
  };

  const confirmDelete = () => {
    const gone = deleting;
    setDeleting(null);
    if (!gone) return;
    roles.remove.mutate(gone.name, {
      onSuccess: () => {
        setPicked(null);
        setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k.split('|')[1] !== gone.name)));
        toast.success(`Role ${gone.name} deleted`);
      },
      onError: (e) => toast.error((e as Error).message),
    });
  };

  // Servers without the feature send neither right
  const hasRights = !!rules?.roles.some((r) => r.manage_users !== undefined || r.manage_base !== undefined);
  const shown: Tab = tab === 'management' && !hasRights ? 'table' : tab;
  const pending = rules ? [...rules.tables, ...rules.folders].filter((t) => t.pending) : [];

  return (
    <Screen
      fill
      title="Roles & rules"
      intro="Pick a role to set what it can reach. Roles are one list for the workspace: a new role reaches every base, with its own rules in each. A table no role may read stays locked for app users; secret keys are not limited by rules."
      actions={
        <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setRoleModal({})}>
          New role
        </Button>
      }
    >
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {isLoading || !rules || !role ? (
        !error && <Loading />
      ) : (
        <>
          {pending.length > 0 && (
            <Note
              action={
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
              }
            >
              {pending.map((p) => p.title).join(', ')} {pending.length === 1 ? 'is' : 'are'} waiting to sync with the login service. Its rules can be changed once it is in step.
            </Note>
          )}

          <section className="grid grid-cols-1 lg:grid-cols-[23rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:flex-1 lg:min-h-0 rounded-xl border border-primary bg-card shadow-xs overflow-hidden">
            <RoleList
              roles={rules.roles}
              selected={role.name}
              members={members}
              tables={(r) => rules.tables.filter((t) => hasAccess(cell('table', r, t.id))).length}
              onSelect={setPicked}
            />
            <div className="flex flex-col min-w-0 lg:min-h-0 p-6 pb-4">
              <RoleHeader role={role} members={members} onEdit={() => setRoleModal({ role })} onDelete={() => setDeleting(role)} />
              {role.name === 'anonymous' && (
                <SwitchBanner
                  label="Anonymous rules also apply to signed-in users"
                  hint={`On: a signed-in user can do everything Anonymous can, plus what their roles give. Off: only their roles count.${everyBase}`}
                  checked={rules.settings.anonymous_for_signed_in}
                  disabled={settingBusy}
                  onChange={(on) =>
                    setSetting({ anonymous_for_signed_in: on }, on ? 'Signed-in users also get Anonymous’ rules' : 'Signed-in users get only their own roles’ rules')
                  }
                />
              )}
              {isCustom(role) && (
                <SwitchBanner
                  label="New users get this role"
                  hint={
                    (role.default
                      ? `Everyone who signs up from now on gets ${role.name} automatically. Users who already have an account keep their current roles.`
                      : `Turn on to give ${role.name} to everyone who signs up from then on.`) +
                    everyBase +
                    (role.manage_users || role.manage_base ? ' This role can manage users or tables: see Management before giving it to everyone.' : '')
                  }
                  checked={role.default}
                  disabled={settingBusy}
                  onChange={(on) => setDefault(role.name, on)}
                  action={
                    role.default && members?.complete && members.without.length > 0 ? (
                      <Button className="h-9!" onClick={() => setGiving(role)}>
                        Also give to {plural(members.without.length, 'user')} without a role
                      </Button>
                    ) : undefined
                  }
                />
              )}

              <div className="mt-5 pt-3 border-t">
                <Tabs<Tab>
                  tabs={[
                    { key: 'table', label: `Tables (${rules.tables.length})` },
                    { key: 'folder', label: `Storage folders (${rules.folders.length})` },
                    ...(hasRights ? [{ key: 'management' as const, label: 'Management' }] : []),
                  ]}
                  value={shown}
                  onChange={setTab}
                />
              </div>
              <div className="mt-4 mb-4 flex flex-col lg:flex-1 lg:min-h-0">
                {shown === 'management' ? (
                  <RoleRights
                    role={role}
                    off={off}
                    busy={roles.manage.isPending}
                    onChange={(right, on) => (on ? setAllowing({ role, right }) : setRight(role.name, right, false))}
                    onOverview={() => navigate(`${developer}/overview`)}
                  />
                ) : shown === 'folder' && rules.folders.length === 0 ? (
                  <Empty icon={<FolderOpen className="w-5 h-5" />} title="No storage folders">
                    Add folders on{' '}
                    <button type="button" className={linkClass} onClick={() => navigate(`${developer}/storage`)}>
                      Storage API
                    </button>
                    , then set who may download and upload files here.
                  </Empty>
                ) : (
                  <RoleRules
                    key={`${shown}|${role.name}`}
                    kind={shown}
                    role={role.name}
                    targets={shown === 'table' ? rules.tables : rules.folders}
                    cell={(target) => cell(shown, role.name, target)}
                    changed={(target) => changes.some((c) => c.kind === shown && c.role === role.name && c.target === target)}
                    onCells={(targets, part) => setCells(shown, role.name, targets, part)}
                  />
                )}
              </div>

              <div className="shrink-0 flex flex-wrap items-center gap-x-6 gap-y-3 border-t pt-4">
                {shown !== 'management' && <Legend kind={shown} anonymous={role.name === 'anonymous'} />}
                {isCustom(role) && members && <AssignedUsers users={members.byRole[role.name] ?? []} complete={members.complete} onOpen={() => navigate(`${developer}/users`)} />}
              </div>
            </div>
          </section>

          {changes.length > 0 && (
            <SaveBar
              text={`${plural(changes.length, 'unsaved rule')}. Saved rules apply to the next request of every app user of ${status.base_title}.`}
              saveLabel="Save rules"
              busy={save.isPending}
              onSave={onSave}
              onDiscard={() => setDraft({})}
            />
          )}
        </>
      )}

      {roleModal && <RoleModal baseId={baseId} role={roleModal.role} onClose={() => setRoleModal(null)} onSaved={onRoleSaved} />}
      {giving && members && (
        <GiveRoleModal baseId={baseId} workspaceId={workspaceId} status={status} role={giving.name} users={members.without} onClose={() => setGiving(null)} />
      )}
      <ConfirmModal
        isOpen={!!allowing}
        title={allowing ? `Let ${allowing.role.name} manage ${RIGHTS[allowing.right].what}?` : ''}
        message={
          allowing
            ? (allowing.role.default ? 'New users get this role, so everyone who signs up could do this. ' : '') + RIGHTS[allowing.right].warning(status.workspace_title)
            : ''
        }
        confirmLabel="Allow"
        onClose={() => setAllowing(null)}
        onConfirm={() => {
          const chosen = allowing;
          setAllowing(null);
          if (chosen) setRight(chosen.role.name, chosen.right, true);
        }}
      />
      <ConfirmModal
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

/** "24 users", or "24+ users" when there are more app users than were read */
const userCount = (members: RoleMembers, role: string) => {
  const n = members.byRole[role]?.length ?? 0;
  return members.complete ? plural(n, 'user') : `${n}+ users`;
};

const SearchInput: React.FC<{ label: string; value: string; onChange: (v: string) => void }> = ({ label, value, onChange }) => (
  <div className="relative flex-1 min-w-48">
    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
    <input aria-label={label} placeholder={label} className={`${inputClass} pl-9`} value={value} onChange={(e) => onChange(e.target.value)} />
  </div>
);

const RoleList: React.FC<{
  roles: AppRole[];
  selected: string;
  members?: RoleMembers;
  tables: (role: string) => number;
  onSelect: (role: string) => void;
}> = ({ roles, selected, members, tables, onSelect }) => {
  const [search, setSearch] = useState('');
  const selectedRef = useRef<HTMLButtonElement>(null);
  // A role just added or renamed can be below the fold. Braces matter: newer browsers return a Promise from
  // scrollIntoView, and React would call that as the effect's cleanup on unmount ("… is not a function").
  useEffect(() => {
    selectedRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);
  const q = search.trim().toLowerCase();
  const shown = roles.filter((r) => roleLabel(r.name).toLowerCase().includes(q));
  const who = (r: AppRole) => {
    if (r.name === 'anonymous') return 'Not signed in';
    if (r.builtin) return 'Every signed-in user';
    return members && userCount(members, r.name);
  };
  const group = (title: string, items: AppRole[]) => (
    <>
      <h2 className="flex shrink-0 items-center justify-between px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {title}
        {title === 'Custom' && items.length > 0 && <span className="font-normal">{items.length}</span>}
      </h2>
      <div className={`flex flex-col gap-1 ${title === 'Custom' ? `lg:min-h-0 lg:overflow-y-auto lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable] ${scrollbarClass}` : ''}`}>
        {items.length === 0 && <p className="px-1 text-sm text-secondary">None yet. Add one with New role.</p>}
        {items.map((r) => {
          const active = r.name === selected;
          return (
            <button
              key={r.name}
              ref={active ? selectedRef : undefined}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(r.name)}
              className={`relative flex shrink-0 items-start gap-3 rounded-lg border py-2.5 pl-3 pr-2 text-left overflow-hidden transition-colors ${
                active ? 'border-brand-300 bg-card' : 'border-transparent hover:bg-gray-100'
              }`}
            >
              {active && <span className="absolute left-0 inset-y-0 w-1 bg-green-600" />}
              <span
                aria-hidden
                className={`w-7 h-7 shrink-0 rounded-md flex items-center justify-center text-xs font-medium uppercase ${
                  active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                }`}
              >
                {r.name === 'anonymous' ? <UserRound className="w-4 h-4" /> : r.builtin ? <UserRoundCheck className="w-4 h-4" /> : r.name.charAt(0)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-medium text-primary break-words min-w-0">{roleLabel(r.name)}</span>
                  {r.builtin && <Badge>Built-in</Badge>}
                  {r.default && <Badge tone="green">Given to new users</Badge>}
                  {r.manage_users && <Badge tone="amber">Manages users</Badge>}
                  {r.manage_base && <Badge tone="amber">Manages base</Badge>}
                </span>
                <span className="block mt-0.5 text-xs text-secondary">{[who(r), plural(tables(r.name), 'table')].filter(Boolean).join(' · ')}</span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
  const builtin = shown.filter((r) => r.builtin);
  const custom = shown.filter(isCustom);
  return (
    <div className="flex flex-col gap-5 p-4 bg-gray-50 border-b lg:min-h-0 lg:border-b-0 lg:border-r">
      <div className="flex shrink-0">
        <SearchInput label="Search roles" value={search} onChange={setSearch} />
      </div>
      {q && shown.length === 0 ? (
        <p className="px-1 text-sm text-secondary">No roles match.</p>
      ) : (
        <>
          {builtin.length > 0 && <div className="flex flex-col shrink-0">{group('Built-in', builtin)}</div>}
          {(custom.length > 0 || !q) && <div className="flex flex-col lg:min-h-0">{group('Custom', custom)}</div>}
        </>
      )}
    </div>
  );
};

const RoleHeader: React.FC<{ role: AppRole; members?: RoleMembers; onEdit: () => void; onDelete: () => void }> = ({ role, members, onEdit, onDelete }) => {
  const about =
    role.name === 'anonymous'
      ? 'Built-in role · anyone with the public key who isn’t signed in'
      : role.builtin
        ? 'Built-in role · every signed-in user'
        : ['Custom role', members && `assigned to ${userCount(members, role.name)}`].filter(Boolean).join(' · ');
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <h2 className="text-[16px] font-semibold text-primary truncate">{roleLabel(role.name)}</h2>
        <p className="text-sm text-secondary">{about}</p>
        {isCustom(role) && role.description && <p className="mt-0.5 text-sm text-secondary break-words">{role.description}</p>}
      </div>
      {isCustom(role) && (
        <>
          <Button className="h-9!" onClick={onEdit}>
            Rename
          </Button>
          <RoleMenu key={role.name} onEdit={onEdit} onDelete={onDelete} />
        </>
      )}
    </div>
  );
};

const RoleMenu: React.FC<{ onEdit: () => void; onDelete: () => void }> = ({ onEdit, onDelete }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open]);
  const item = (label: string, icon: React.ReactNode, run: () => void, look: string) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        setOpen(false);
        run();
      }}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm ${look}`}
    >
      {icon}
      {label}
    </button>
  );
  return (
    <div ref={ref} className="relative">
      <Button className="h-9! px-3!" aria-label="More actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <MoreHorizontal className="w-4 h-4" />
      </Button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-20 mt-1 w-48 rounded-xl border bg-card p-1 shadow-lg">
          {item('Edit description', <Pencil className="w-4 h-4" />, onEdit, 'text-primary hover:bg-gray-100')}
          {item('Delete role', <Trash2 className="w-4 h-4" />, onDelete, 'text-red-600 hover:bg-red-50')}
        </div>
      )}
    </div>
  );
};

const SwitchBanner: React.FC<{
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  action?: React.ReactNode;
}> = ({ label, hint, checked, disabled, onChange, action }) => (
  <div className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border px-4 py-3 ${checked ? 'border-brand-300 bg-brand-50' : 'bg-gray-50'}`}>
    <Toggle label={label} checked={checked} disabled={disabled} onChange={onChange} />
    <div className="flex-1 min-w-60">
      <div className={`text-sm font-medium ${checked ? 'text-green-800' : 'text-primary'}`}>{label}</div>
      <div className={`mt-0.5 text-xs leading-snug ${checked ? 'text-green-700' : 'text-secondary'}`}>{hint}</div>
    </div>
    {action}
  </div>
);

const SCOPE_LOOK: Record<Scope, string> = {
  all: 'bg-brand-50 text-green-800 border-brand-300',
  own: 'bg-blue-50 text-blue-800 border-blue-200',
  none: 'bg-card text-gray-700 border-gray-300',
};
const SCOPE_NAME: Record<Scope, string> = { none: 'None', own: 'Own', all: 'All' };

/** value '' shows the placeholder: the rows being set together differ */
const ScopeSelect: React.FC<{ value: Scope | ''; placeholder?: string; onChange: (v: Scope) => void; anonymous: boolean; disabled?: boolean; label: string }> = ({
  value,
  placeholder,
  onChange,
  anonymous,
  disabled,
  label,
}) => (
  <span className={`relative inline-block w-28 ${disabled ? 'opacity-50' : ''}`}>
    <select
      aria-label={label}
      disabled={disabled}
      value={value}
      onChange={(e) => onChange(e.target.value as Scope)}
      className={`h-8 w-full appearance-none rounded-lg border pl-3 pr-8 text-sm ${SCOPE_LOOK[value || 'none']}`}
    >
      {placeholder && (
        <option value="" disabled>
          {placeholder}
        </option>
      )}
      {(['none', 'own', 'all'] as const)
        .filter((s) => !(anonymous && s === 'own'))
        .map((s) => (
          <option key={s} value={s}>
            {SCOPE_NAME[s]}
          </option>
        ))}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
  </span>
);

/** What one role can manage. Unlike the rules of tables and folders, a switch here is saved at once. */
const RoleRights: React.FC<{
  role: AppRole;
  off: Record<Right, boolean>;
  busy: boolean;
  onChange: (right: Right, on: boolean) => void;
  onOverview: () => void;
}> = ({ role, off, busy, onChange, onOverview }) => {
  if (!isCustom(role)) {
    return (
      <Empty icon={<ShieldCheck className="w-5 h-5" />} title="Only for custom roles">
        {role.name === 'anonymous' ? 'Visitors' : 'Everyone who signs up'} would get this too. Make a role with New role, allow it here, and give it to the people who manage your app.
      </Empty>
    );
  }
  return (
    <div>
      <p className="text-sm text-secondary">Only users with a role that is allowed here can do this from your app. Changes here are saved at once.</p>
      {(['manage_users', 'manage_base'] as const)
        .filter((right) => role[right] !== undefined)
        .map((right) => (
          <SwitchBanner
            key={right}
            label={RIGHTS[right].label}
            hint={role[right] && off[right] ? `Not in effect yet: turn on ${RIGHTS[right].api} in Overview.` : RIGHTS[right].hint}
            checked={!!role[right]}
            disabled={busy}
            onChange={(on) => onChange(right, on)}
            action={
              role[right] && off[right] ? (
                <Button className="h-9!" onClick={onOverview}>
                  Open Overview
                </Button>
              ) : undefined
            }
          />
        ))}
    </div>
  );
};

/** One role's rules: a row per table or folder with a Read and a Write scope; ticked rows can be set together */
const RoleRules: React.FC<{
  kind: Kind;
  role: string;
  targets: RuleTarget[];
  cell: (target: string) => RuleCell;
  changed: (target: string) => boolean;
  onCells: (targets: string[], part: Partial<RuleCell>) => void;
}> = ({ kind, role, targets, cell, changed, onCells }) => {
  const [search, setSearch] = useState('');
  const [onlyAccess, setOnlyAccess] = useState(false);
  const [ticked, setTicked] = useState<string[]>([]);
  const [read, write] = kind === 'table' ? ['Read', 'Write'] : ['Download', 'Upload'];
  const noun = kind === 'table' ? 'table' : 'folder';
  const anonymous = role === 'anonymous';
  const q = search.trim().toLowerCase();
  // A row just set to None stays until it is saved, so it doesn't vanish under the pointer
  const shown = targets.filter((t) => t.title.toLowerCase().includes(q) && (!onlyAccess || hasAccess(cell(t.id)) || changed(t.id)));
  const open = shown.filter((t) => t.supported && !t.pending).map((t) => t.id);
  // Only rows on screen are set: a hidden one can't be changed by surprise
  const chosen = open.filter((id) => ticked.includes(id));
  const common = (part: keyof RuleCell) => {
    const values = new Set(chosen.map((id) => cell(id)[part]));
    return values.size === 1 ? [...values][0] : '';
  };

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <SearchInput label={`Search ${noun}s`} value={search} onChange={setSearch} />
        <button
          type="button"
          aria-pressed={onlyAccess}
          onClick={() => setOnlyAccess((v) => !v)}
          className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm whitespace-nowrap transition-colors ${
            onlyAccess ? 'border-brand-300 bg-brand-50 text-green-700' : 'border-gray-300 bg-card text-primary hover:bg-gray-50'
          }`}
        >
          {onlyAccess && <Check className="w-4 h-4" />}
          Only with access
        </button>
        <span className="text-sm text-secondary whitespace-nowrap" title={`A new ${noun} gives this role no access until you set it here`}>
          New {noun}s: None
        </span>
      </div>

      {chosen.length > 0 && (
        <div className="mt-3 flex shrink-0 flex-wrap items-center gap-3 rounded-lg border bg-gray-50 px-3 py-2 text-sm text-primary">
          <span className="flex-1">{plural(chosen.length, noun)} selected</span>
          {(
            [
              ['read', read],
              ['write', write],
            ] as const
          ).map(([part, label]) => (
            <span key={part} className="inline-flex items-center gap-2">
              {label}
              <ScopeSelect label={`${label} for selected ${noun}s`} value={common(part)} placeholder="Mixed" anonymous={anonymous} onChange={(v) => onCells(chosen, { [part]: v })} />
            </span>
          ))}
          <button type="button" className={linkClass} onClick={() => setTicked([])}>
            Clear
          </button>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="mt-4">
          <Empty title={targets.length === 0 ? `No ${noun}s yet` : q ? `No ${noun}s match` : `${roleLabel(role)} has no access yet`}>
            {targets.length > 0 && onlyAccess && (
              <button type="button" className={linkClass} onClick={() => setOnlyAccess(false)}>
                Show all {noun}s
              </button>
            )}
          </Empty>
        </div>
      ) : (
        <div className={`mt-3 overflow-auto rounded-lg border lg:min-h-0 ${scrollbarClass}`}>
          <table className="w-full border-separate border-spacing-0 text-sm [&_th]:sticky [&_th]:top-0 [&_th]:z-1 [&_th]:border-b [&_th]:bg-gray-50 [&_th]:py-2.5 [&_th]:px-2 [&_th:first-child]:pl-4 [&_td:first-child]:pl-4 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-gray-500 [&_tr+tr_td]:border-t [&_td]:px-2 [&_td]:py-2.5">
            <thead>
              <tr>
                <th className="w-11">
                  <input
                    type="checkbox"
                    aria-label={`Select all ${noun}s`}
                    className={checkboxClass}
                    disabled={open.length === 0}
                    checked={open.length > 0 && chosen.length === open.length}
                    onChange={(e) => setTicked(e.target.checked ? open : [])}
                  />
                </th>
                <th>{noun}</th>
                <th className="w-36">{read}</th>
                <th className="w-36">{write}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => {
                const c = cell(t.id);
                const locked = !t.supported || t.pending;
                return (
                  <tr key={t.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${t.title}`}
                        className={checkboxClass}
                        disabled={locked}
                        checked={chosen.includes(t.id)}
                        onChange={(e) => setTicked((l) => (e.target.checked ? [...l, t.id] : l.filter((x) => x !== t.id)))}
                      />
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        {kind === 'table' ? <Table2 className="w-4 h-4 shrink-0 text-gray-400" /> : <FolderOpen className="w-4 h-4 shrink-0 text-gray-400" />}
                        <span className="text-primary break-words min-w-0">{t.title}</span>
                        {changed(t.id) && <span role="img" aria-label="Not saved yet" title="Not saved yet" className="w-1.5 h-1.5 shrink-0 rounded-full bg-amber-500" />}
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
                      {c.read === 'own' && c.write === 'all' && (
                        <p className="mt-1 text-xs text-amber-700">
                          {read} is Own but {write.toLowerCase()} is All: users can change and delete {noun === 'table' ? 'records' : 'files'} of others that they can’t see.
                        </p>
                      )}
                    </td>
                    <td>
                      <ScopeSelect label={`${read} for ${role} on ${t.title}`} value={c.read} anonymous={anonymous} disabled={locked} onChange={(v) => onCells([t.id], { read: v })} />
                    </td>
                    <td>
                      <ScopeSelect label={`${write} for ${role} on ${t.title}`} value={c.write} anonymous={anonymous} disabled={locked} onChange={(v) => onCells([t.id], { write: v })} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
};

const Legend: React.FC<{ kind: Kind; anonymous: boolean }> = ({ kind, anonymous }) => {
  const noun = kind === 'table' ? 'record' : 'file';
  return (
    <p className="flex-1 min-w-60 text-xs text-secondary">
      <b className="font-medium text-primary">All</b>: every {noun}.{' '}
      {!anonymous && (
        <>
          <b className="font-medium text-primary">Own</b>: only {noun}s the user created.{' '}
        </>
      )}
      <b className="font-medium text-primary">None</b>: no access.
      {anonymous && ` Anonymous has no own ${noun}s.`}
      {kind === 'table' && (
        <>
          {' '}
          A rule covers whole records: who may write a record may write every field of it. Keep fields like a role, a price or “paid” in a table users
          can’t write, or change them only from your backend with a secret key.
        </>
      )}
    </p>
  );
};

const AVATAR_LOOK = ['bg-green-600', 'bg-sky-600', 'bg-purple-600'];
const initials = (u: AppUser) => (u.first_name && u.last_name ? u.first_name.charAt(0) + u.last_name.charAt(0) : personName(u).slice(0, 2)).toUpperCase();

const AssignedUsers: React.FC<{ users: AppUser[]; complete: boolean; onOpen: () => void }> = ({ users, complete, onOpen }) => (
  <div className="flex items-center gap-3">
    <span className="flex -space-x-1">
      {users.slice(0, 3).map((u, i) => (
        <span key={u.id} title={personName(u)} className={`w-7 h-7 rounded-full ring-2 ring-white flex items-center justify-center text-[10px] font-semibold text-white ${AVATAR_LOOK[i]}`}>
          {initials(u)}
        </span>
      ))}
    </span>
    <button type="button" className={`inline-flex items-center gap-1 ${linkClass}`} onClick={onOpen}>
      {complete ? plural(users.length, 'assigned user') : `${users.length}+ assigned users`}
      <ArrowRight className="w-3.5 h-3.5" />
    </button>
  </div>
);

// Accounts are shared by the workspace, so the users without a role here can be people of another base's app:
// say who they are before giving them access
const GiveRoleModal: React.FC<{ baseId: string; workspaceId: string; status: AppAuthStatus; role: string; users: AppUser[]; onClose: () => void }> = ({
  baseId,
  workspaceId,
  status,
  role,
  users: current,
  onClose,
}) => {
  const give = useGiveRole(workspaceId, baseId);
  const toast = useToast();
  const [users] = useState(current); // the list confirmed is the list changed
  const submit = () =>
    give.mutate(
      { role, userIds: users.map((u) => u.id) },
      {
        onSuccess: ({ given, failed }) => {
          if (failed) toast.error(`${plural(given, 'user')} got ${role}; ${failed} could not be changed. Try again.`);
          else toast.success(`${plural(given, 'user')} got ${role}`);
          onClose();
        },
        onError: (e) => toast.error((e as Error).message),
      },
    );
  return (
    <Modal
      open
      title={`Give ${role} to ${plural(users.length, 'user')}?`}
      subtitle={`They have no custom role on ${status.base_title}.`}
      icon={<ShieldCheck />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={give.isPending} onClick={submit}>
            Give role
          </Button>
        </>
      }
    >
      <p className="text-sm text-secondary">
        App accounts are shared by every base in {status.workspace_title}, so this can include people who only use another base’s app. They get the access {role} gives on their next request.
      </p>
      <ul className="mt-4 max-h-64 overflow-y-auto rounded-xl border divide-y">
        {users.map((u) => (
          <li key={u.id} className="px-4 py-2.5 text-sm">
            <span className="text-primary">{personName(u)}</span>
            {personName(u) !== u.email && <span className="ml-2 text-secondary">{u.email}</span>}
          </li>
        ))}
      </ul>
    </Modal>
  );
};

const RoleModal: React.FC<{ baseId: string; role?: AppRole; onClose: () => void; onSaved: (name: string, before?: string) => void }> = ({ baseId, role, onClose, onSaved }) => {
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
        toast.success(role ? 'Role saved' : `Role ${name.trim()} added`);
        onSaved(name.trim(), role?.name);
        onClose();
      },
      onError: (e: unknown) => toast.error((e as Error).message),
    };
    if (role) update.mutate({ role: role.name, name: name.trim() !== role.name ? name.trim() : undefined, description }, opts);
    else create.mutate({ name: name.trim(), description: description.trim() || undefined }, opts);
  };
  return (
    <Modal
      open
      title={role ? `Edit ${role.name}` : 'New role'}
      subtitle={role ? undefined : 'Next, set its tables and folders, and what it can manage.'}
      icon={<ShieldCheck />}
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
      <div className="flex flex-col gap-5">
        <Field label="Name *" hint={role ? 'Renaming keeps the role’s rules and users.' : 'e.g. editor, manager, customer'} error={nameError}>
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
