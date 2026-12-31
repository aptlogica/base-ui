// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FlaskConical, Laptop, UserPen, UserPlus, Users, X } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import {
  useAppRules,
  useAppUser,
  useAppUserMutations,
  useAppUsers,
  useEmailLinks,
  useLoginSettings,
  useUserSummary,
  useWorkspaceAppAuth,
  useWorkspaceLoginSettings,
  useWorkspaceRoles,
} from '../../../hooks/useDeveloper';
import type {
  AppAuthStatus,
  AppUser,
  AppUserAction,
  AppUserBaseSummary,
  AppUserDetail,
  AppUserEmail,
  AppUserStatus,
  CreateAppUserResult,
  EmailLinkApp,
  UserAttribute,
  WorkspaceLoginSettings,
} from '../../../types/developer';
import {
  Badge,
  Button,
  Check,
  ChoiceCard,
  ConfirmModal,
  Empty,
  ErrorNote,
  Field,
  Loading,
  Modal,
  Note,
  Screen,
  bleedTableClass,
  capsClass,
  focusClass,
  formatDate,
  iconButtonClass,
  inputClass,
  linkClass,
  selectClass,
  tableCardClass,
  timeAgo,
  tintClass,
  type Tone,
} from './ui';

const PAGE_SIZE = 20;

const STATUS: Record<AppUserStatus, { label: string; tone: Tone; hint: string }> = {
  active: { label: 'Active', tone: 'green', hint: 'Can sign in.' },
  pending: { label: 'Pending', tone: 'blue', hint: 'Invited, or signed up and not verified yet. Can’t sign in until they confirm.' },
  blocked: { label: 'Blocked', tone: 'red', hint: 'Can’t sign in. Sessions were ended when blocked.' },
};

const EmailVerified: React.FC<{ user: Pick<AppUser, 'email_verified'> }> = ({ user }) =>
  user.email_verified ? <Badge tone="green">Verified</Badge> : <Badge tone="amber">Not verified</Badge>;

const statusHint = (u: Pick<AppUser, 'status' | 'pending_reason'>) => {
  if (u.status === 'pending' && u.pending_reason === 'invite') return 'Invited. Can’t sign in until they open the invite and set a password.';
  if (u.status === 'pending' && u.pending_reason === 'signup') return 'Signed up. Can’t sign in until they confirm their email.';
  return STATUS[u.status]?.hint;
};

const fullName = (u: Pick<AppUser, 'first_name' | 'last_name'>) => [u.first_name, u.last_name].filter(Boolean).join(' ');

/**
 * The workspace's login settings. With a base they come with the base's (and its default roles are the effective
 * ones); without one, from the workspace Developer.
 */
const useWorkspaceSettings = (workspaceId: string, baseId: string): { ws?: WorkspaceLoginSettings; defaultRoles?: string[]; redirects?: number } => {
  const { data: base } = useLoginSettings(baseId);
  const { data: ws } = useWorkspaceLoginSettings(baseId ? '' : workspaceId);
  if (baseId) return { ws: base?.workspace, defaultRoles: base?.base.default_roles, redirects: base?.base.redirect_urls?.length };
  return { ws, defaultRoles: ws?.default_roles };
};

/** The custom roles to pick from: the base's, or the workspace's one list */
const useRoleNames = (workspaceId: string, baseId: string): { name: string; description?: string }[] => {
  const { data: rules } = useAppRules(baseId);
  const { data: wsRoles } = useWorkspaceRoles(baseId ? '' : workspaceId);
  if (baseId) return (rules?.roles ?? []).filter((r) => !r.builtin);
  return wsRoles?.roles ?? [];
};

const useDebounced = <T,>(value: T, ms = 300) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

// Developer › App users: the workspace's app users, with their roles on this base. Without a base (the workspace
// Developer): their roles in any app, one list of roles for every app, and what they can do in each.
const UsersScreen: React.FC<{ baseId: string; workspaceId: string; status?: AppAuthStatus; workspaceTitle?: string }> = ({
  baseId,
  workspaceId,
  status,
  workspaceTitle,
}) => {
  const workspaceMode = !baseId;
  const wsTitle = workspaceTitle ?? status?.workspace_title ?? 'the workspace';
  const baseTitle = status?.base_title ?? '';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AppUserStatus | ''>('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const q = useDebounced(search.trim());

  useEffect(() => setPage(1), [q, statusFilter]);

  const { data, isLoading, isFetching, error, refetch } = useAppUsers(workspaceId, baseId, { search: q, status: statusFilter, page, page_size: PAGE_SIZE });
  // With App access "every app", access doesn't limit anyone, so "No access" would only confuse
  const { ws: login } = useWorkspaceSettings(workspaceId, baseId);
  const accessMatters = !!login && login.app_access !== 'every_app';

  return (
    <Screen
      title="App users"
      intro={
        workspaceMode
          ? `People who sign in to the apps of ${wsTitle}. One account and one list of roles for every base; rules set what each role may do in each base.`
          : `People who sign in to your apps. Accounts are shared by every base in ${wsTitle}; roles below are for ${baseTitle}.`
      }
      actions={
        <Button variant="primary" icon={<UserPlus className="w-4 h-4" />} onClick={() => setAdding(true)}>
          Add user
        </Button>
      }
    >
      <div className="flex flex-wrap gap-3">
        <div className="flex-[0_1_285px]">
          <input aria-label="Search app users" className={inputClass} placeholder="Search by email or name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select aria-label="Status" className={`${selectClass} w-[175px]!`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as AppUserStatus | '')}>
          <option value="">All statuses</option>
          {(Object.keys(STATUS) as AppUserStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS[s].label}
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {isLoading ? (
        <Loading />
      ) : !data || data.items.length === 0 ? (
        <Empty icon={<Users className="w-5 h-5" />} title={q || statusFilter ? 'No app users match' : 'No app users yet'}>
          {q || statusFilter ? 'Try another search or status.' : 'Users appear here when they sign up in your app, or when you add or invite them.'}
        </Empty>
      ) : (
        <section className={`${tableCardClass} ${isFetching ? 'opacity-70' : ''}`}>
          <div className="overflow-x-auto">
            <table className={`${bleedTableClass} min-w-[615px]`}>
              <thead>
                <tr>
                  <th className="w-[32%]">User</th>
                  <th className="w-[13%]">Status</th>
                  <th className="w-[15%]">Email verified</th>
                  <th className="w-[26%]">{workspaceMode ? 'Roles' : `Roles on ${baseTitle}`}</th>
                  <th className="w-[14%]">Joined</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id} onClick={() => setSelected(u.id)} className="cursor-pointer hover:bg-gray-50">
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar user={u} />
                        <div className="min-w-0">
                          <div className="font-medium text-primary truncate">{fullName(u) || u.email}</div>
                          {fullName(u) && <div className="text-xs text-gray-600 truncate">{u.email}</div>}
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge tone={STATUS[u.status]?.tone}>{STATUS[u.status]?.label ?? u.status}</Badge>
                    </td>
                    <td>
                      <EmailVerified user={u} />
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {accessMatters && u.has_access === false && <Badge tone="amber">No access to this app</Badge>}
                        <Badge>Authenticated</Badge>
                        {(u.roles ?? []).map((r) => (
                          <Badge key={r} tone="green">
                            {r}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap">{formatDate(u.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-end gap-2 border-t px-4 py-2.5 text-sm text-secondary">
            <span>Page {data.page}</span>
            <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={iconButtonClass}>
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button type="button" aria-label="Next page" disabled={!data.has_more} onClick={() => setPage((p) => p + 1)} className={iconButtonClass}>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {selected && <UserPanel baseId={baseId} workspaceId={workspaceId} userId={selected} baseTitle={baseTitle} onClose={() => setSelected(null)} />}
      {adding && (
        <AddUserModal
          baseId={baseId}
          workspaceId={workspaceId}
          baseTitle={baseTitle}
          workspaceTitle={wsTitle}
          onClose={() => setAdding(false)}
          onAdded={(u) => {
            setAdding(false);
            setSelected(u.id);
          }}
        />
      )}
    </Screen>
  );
};

const Avatar: React.FC<{ user: Pick<AppUser, 'email' | 'first_name'> }> = ({ user }) => (
  <span className="w-8 h-8 shrink-0 rounded-full bg-green-100 text-green-700 text-sm font-semibold flex items-center justify-center uppercase">
    {(user.first_name || user.email || '?').charAt(0)}
  </span>
);

const ACTION_DONE: Record<AppUserAction, string> = {
  block: 'User blocked and signed out',
  unblock: 'User unblocked',
  activate: 'User activated',
  'sign-out': 'Signed out on every device',
  'password-reset': 'Password reset email queued',
  'resend-invite': 'Invite queued',
  'resend-verification': 'Verification email queued',
};

const EMAIL_NAME: Record<AppUserEmail['kind'], string> = {
  invite: 'Invite',
  verify_email: 'Verification email',
  reset_password: 'Password reset email',
  welcome: 'Welcome email',
};

/** The action that sends this email again, when it still makes sense for the user */
const resendAction = (u: AppUserDetail): AppUserAction | undefined => {
  switch (u.last_email?.kind) {
    case 'invite':
      return u.status === 'pending' ? 'resend-invite' : undefined;
    case 'verify_email':
      return u.status === 'pending' || (u.status === 'active' && !u.email_verified) ? 'resend-verification' : undefined;
    case 'reset_password':
      return u.status === 'active' ? 'password-reset' : undefined;
    default:
      return undefined;
  }
};

const LastEmail: React.FC<{ user: AppUserDetail; busy: boolean; onResend: (a: AppUserAction) => void }> = ({ user, busy, onResend }) => {
  const last = user.last_email;
  if (!last) return null;
  const name = EMAIL_NAME[last.kind] ?? 'Email';
  if (last.status !== 'failed') return <>{last.status === 'sent' ? ` ${name} sent ${timeAgo(last.at).toLowerCase()}.` : ` ${name} is waiting to be sent.`}</>;
  const again = resendAction(user);
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-3 text-red-600">
      {name} could not be sent.
      {again && (
        <button type="button" className={linkClass} disabled={busy} onClick={() => onResend(again)}>
          Send again
        </button>
      )}
    </span>
  );
};

/** The actions that send an email with a link */
const EMAIL_ACTIONS: ReadonlySet<AppUserAction> = new Set<AppUserAction>(['password-reset', 'resend-invite', 'resend-verification']);

// Shows the address the link in the email opens, before it is sent; with several apps, one is picked
const EmailLinkPicker: React.FC<{ links: EmailLinkApp[]; value?: EmailLinkApp; onPick: (baseId: string) => void }> = ({ links, value, onPick }) => {
  if (!value) return null;
  return (
    <div className="flex flex-col gap-1.5 text-xs text-gray-600">
      {links.length > 1 && (
        <label className="flex items-center gap-2">
          <span className="shrink-0">Links in emails open</span>
          <select aria-label="App the email link opens" className={selectClass} value={value.base_id} onChange={(e) => onPick(e.target.value)}>
            {links.map((l) => (
              <option key={l.base_id} value={l.base_id}>
                {l.title}
                {l.access ? '' : ' (no access)'}
              </option>
            ))}
          </select>
        </label>
      )}
      <span>
        {links.length > 1 ? 'Address: ' : 'Links in emails open '}
        <span className="wrap-anywhere font-mono text-primary">{value.url}</span>
      </span>
      {!value.access && <span className="text-warning-700">This user has no access to {value.title}, so they can’t sign in there.</span>}
    </div>
  );
};

// Side panel: profile, roles on this base, devices and actions
const UserPanel: React.FC<{ baseId: string; workspaceId: string; userId: string; baseTitle: string; onClose: () => void }> = ({
  baseId,
  workspaceId,
  userId,
  baseTitle,
  onClose,
}) => {
  const workspaceMode = !baseId;
  const { data: user, isLoading, error } = useAppUser(workspaceId, baseId, userId);
  const customRoles = useRoleNames(workspaceId, baseId);
  const m = useAppUserMutations(workspaceId, baseId);
  const toast = useToast();
  const navigate = useNavigate();
  const { workspaceId: wsParam } = useParams();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'delete' | 'block' | 'close' | null>(null);

  // The app the links in emails open: the one picked, else the first, which is one the user can use if there is one
  const { data: links = [] } = useEmailLinks(workspaceId, baseId, userId);
  const [linkBase, setLinkBase] = useState('');
  const link = links.find((l) => l.base_id === linkBase) ?? links[0];

  const run = (action: AppUserAction) =>
    m.action.mutate({ id: userId, action, ...(workspaceMode && link && EMAIL_ACTIONS.has(action) ? { linkBaseId: link.base_id } : {}) }, { onSuccess: () => toast.success(ACTION_DONE[action]), onError: (e) => toast.error((e as Error).message) });

  // In the workspace the roles are one list: the user gets the same roles in every app
  const heldRoles = (u: AppUserDetail) => (workspaceMode ? [...new Set(u.apps.flatMap((a) => a.roles ?? []))] : (u.roles ?? []));
  const rolesDiffer = (u: AppUserDetail) => workspaceMode && new Set(u.apps.map((a) => [...(a.roles ?? [])].sort().join('|'))).size > 1;
  const rolesBusy = m.roles.isPending || m.workspaceRoles.isPending;

  // Changes to apps and roles wait for Save
  const [draftRoles, setDraftRoles] = useState<string[] | null>(null);
  const [draftApps, setDraftApps] = useState<string[] | null>(null);
  const heldApps = (u: AppUserDetail) => u.apps.filter((a) => a.access).map((a) => a.base_id);
  const shownRoles = (u: AppUserDetail) => draftRoles ?? heldRoles(u);
  const shownApps = (u: AppUserDetail) => draftApps ?? heldApps(u);
  const dirty = !!draftRoles || !!draftApps;
  const saving = rolesBusy || m.apps.isPending;

  // Back to what the user holds: nothing left to save
  const draftOf = (held: string[], item: string, on: boolean, current: string[]) => {
    const next = on ? [...current, item] : current.filter((x) => x !== item);
    return next.length === held.length && next.every((x) => held.includes(x)) ? null : next;
  };
  const toggleRole = (u: AppUserDetail, role: string, on: boolean) => {
    const next = draftOf(heldRoles(u), role, on, shownRoles(u));
    // Different roles per app: the same list as the one shown still makes them equal
    setDraftRoles(next ?? (rolesDiffer(u) ? heldRoles(u) : null));
  };
  const toggleApp = (u: AppUserDetail, appBaseId: string, on: boolean) => setDraftApps(draftOf(heldApps(u), appBaseId, on, shownApps(u)));

  const discard = () => {
    setDraftRoles(null);
    setDraftApps(null);
  };
  const save = async () => {
    try {
      if (draftApps) {
        await m.apps.mutateAsync({ id: userId, baseIds: draftApps });
        setDraftApps(null);
      }
      if (draftRoles) {
        if (workspaceMode) await m.workspaceRoles.mutateAsync({ id: userId, req: { roles: draftRoles } });
        else await m.roles.mutateAsync({ id: userId, roles: draftRoles });
        setDraftRoles(null);
      }
      toast.success('User saved');
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const close = () => (dirty ? setConfirm('close') : onClose());
  const name = user ? fullName(user) || user.email : '';

  return (
    <>
      {/* A dialog takes the place of the panel */}
      {!editing && !confirm && (
        <div className="absolute inset-0 z-40 flex justify-end">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/17" onClick={close} />
          <aside role="dialog" aria-label="App user" className="relative w-full max-w-[360px] h-full bg-card flex flex-col">
            <div className="shrink-0 flex items-center gap-2 px-6 py-4.5 border-b">
              <strong className="flex-1 text-sm font-semibold text-primary truncate">{name || 'App user'}</strong>
              <button type="button" aria-label="Close" onClick={close} className={iconButtonClass}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-6 flex flex-col gap-6.5 [&>section]:shrink-0">
              {error && <ErrorNote error={error} />}
              {isLoading || !user ? (
                !error && <Loading />
              ) : (
                <>
                  <section className="flex items-start gap-3">
                    <Avatar user={user} />
                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <span className="text-sm text-primary break-all">{user.email}</span>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone={STATUS[user.status]?.tone}>{STATUS[user.status]?.label ?? user.status}</Badge>
                        <EmailVerified user={user} />
                      </div>
                      <p className="text-xs text-gray-600">
                        Joined {formatDate(user.created_at)}. {statusHint(user)}
                        <LastEmail user={user} busy={m.action.isPending} onResend={run} />
                      </p>
                    </div>
                    <Button onClick={() => setEditing(true)}>Edit</Button>
                  </section>

                  {user.attributes && Object.keys(user.attributes).length > 0 && (
                    <section className="flex flex-col gap-1.5">
                      <h3 className={capsClass}>Profile</h3>
                      <dl className="flex flex-col gap-1.5 text-sm text-primary">
                        {Object.entries(user.attributes).map(([k, v]) => (
                          <div key={k} className="flex items-center gap-4">
                            <dt className="font-mono break-all">{k}</dt>
                            <dd>{v.join(', ')}</dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  )}

                  <section className="flex flex-col gap-1.5">
                    <h3 className={capsClass}>
                      Apps {workspaceMode && <span className="font-normal normal-case tracking-normal">Access per app</span>}
                    </h3>
                    {user.app_access === 'every_app' && (
                      <p className="text-xs text-gray-600">
                        App access is “Every app”, so this user can sign in to every app. What you tick here counts once you change App access in Login settings.
                      </p>
                    )}
                    {user.apps.length === 0 ? (
                      <p className="text-sm text-secondary">No base of this workspace has its API on.</p>
                    ) : (
                      user.apps.map((a) => (
                        <Check
                          key={a.base_id}
                          label={`Access to ${a.title}`}
                          disabled={saving}
                          checked={shownApps(user).includes(a.base_id)}
                          onChange={(on) => toggleApp(user, a.base_id, on)}
                        >
                          {a.title} {a.base_id === baseId && <span className="text-xs text-gray-600">(this base)</span>}
                          {workspaceMode && a.roles?.length > 0 && <span className="text-xs text-gray-600">{a.roles.join(', ')}</span>}
                        </Check>
                      ))
                    )}
                  </section>

                  <section className="flex flex-col gap-1.5">
                    <h3 className={capsClass}>
                      {workspaceMode ? 'Roles ' : `Roles on ${baseTitle}`}
                      {workspaceMode && <span className="font-normal normal-case tracking-normal">One list for all bases</span>}
                    </h3>
                    {rolesDiffer(user) && (
                      <p className="text-xs text-warning-700">
                        This user has different roles in different apps ({user.apps.filter((a) => a.roles?.length).map((a) => `${a.title}: ${a.roles.join(', ')}`).join('; ')}). A change here gives the
                        same roles in every app.
                      </p>
                    )}
                    <Check checked disabled>
                      Authenticated <span className="text-xs text-gray-600">(every signed-in user)</span>
                    </Check>
                    {customRoles.length === 0 ? (
                      <p className="text-sm text-secondary">No custom roles yet. Add them on Roles & rules.</p>
                    ) : (
                      customRoles.map((r) => (
                        <Check
                          key={r.name}
                          label={`Role ${r.name}`}
                          disabled={saving}
                          checked={shownRoles(user).includes(r.name)}
                          onChange={(on) => toggleRole(user, r.name, on)}
                        >
                          <span title={r.description}>{r.name}</span>
                        </Check>
                      ))
                    )}
                    <Button
                      variant="ghost"
                      className="self-start px-0! hover:bg-transparent!"
                      icon={<FlaskConical className="w-4 h-4" />}
                      onClick={() =>
                        navigate(
                          workspaceMode
                            ? `/workspace/${wsParam}/developer/test?user=${encodeURIComponent(user.id)}`
                            : `/workspace/${wsParam}/base/${baseId}/developer/test?user=${encodeURIComponent(user.id)}`,
                        )
                      }
                    >
                      Test as this user
                    </Button>
                  </section>

                  {workspaceMode && <UserSummarySection workspaceId={workspaceId} userId={user.id} />}

                  <section className="flex flex-col gap-2">
                    <div className="flex items-center gap-3">
                      <h3 className={`${capsClass} flex-1`}>Signed in on</h3>
                      {user.sessions.length > 0 && (
                        <button
                          type="button"
                          className="min-h-[21px] text-sm font-medium text-red-700 hover:text-red-800 disabled:opacity-50"
                          disabled={m.action.isPending}
                          onClick={() => run('sign-out')}
                        >
                          Sign out everywhere
                        </button>
                      )}
                    </div>
                    {user.sessions.length === 0 ? (
                      <p className="text-sm text-secondary">Not signed in anywhere.</p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {user.sessions.map((s) => (
                          <li key={s.id} className="flex items-center gap-3 rounded-xl border px-4 py-3">
                            <Laptop className="w-4 h-4 shrink-0 text-gray-500" />
                            <div className="flex-1 min-w-0 text-sm">
                              <div className="flex items-center gap-2 text-primary">
                                {s.ip_address || 'Unknown address'} {s.this_base && <Badge tone="green">This base</Badge>}
                              </div>
                              <div className="text-xs text-gray-600">
                                Since {formatDate(s.started_at)} · active {timeAgo(s.last_access_at).toLowerCase()}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="flex flex-col gap-2.5">
                    <h3 className={capsClass}>Actions</h3>
                    {user.status !== 'blocked' && <EmailLinkPicker links={links} value={link} onPick={setLinkBase} />}
                    <div className="flex flex-wrap gap-2">
                      {user.status === 'pending' && (
                        <>
                          {user.pending_reason !== 'signup' && (
                            <Button busy={m.action.isPending} onClick={() => run('resend-invite')}>
                              Send invite again
                            </Button>
                          )}
                          {user.pending_reason !== 'invite' && (
                            <Button busy={m.action.isPending} onClick={() => run('resend-verification')}>
                              Send verification again
                            </Button>
                          )}
                          <Button busy={m.action.isPending} onClick={() => run('activate')}>
                            Activate now
                          </Button>
                        </>
                      )}
                      {user.status === 'active' && !user.email_verified && (
                        <Button busy={m.action.isPending} onClick={() => run('resend-verification')}>
                          Send verification again
                        </Button>
                      )}
                      {user.status === 'active' && (
                        <Button busy={m.action.isPending} onClick={() => run('password-reset')}>
                          Send password reset
                        </Button>
                      )}
                      {user.status === 'blocked' && (
                        <Button busy={m.action.isPending} onClick={() => run('unblock')}>
                          Unblock
                        </Button>
                      )}
                    </div>
                  </section>

                  <section className="flex flex-col gap-2.5 border-t pt-5">
                    <h3 className={capsClass}>Remove access</h3>
                    <div className="flex flex-wrap gap-2">
                      {user.status !== 'blocked' && (
                        <Button variant="remove" onClick={() => setConfirm('block')}>
                          Block
                        </Button>
                      )}
                      <Button variant="remove" onClick={() => setConfirm('delete')}>
                        Delete user
                      </Button>
                    </div>
                  </section>
                </>
              )}
            </div>
            {dirty && (
              <div className="shrink-0 flex flex-wrap items-center gap-3 border-t bg-card pl-6 pr-4 py-3">
                <span className="flex-[1_1_90px] text-sm text-primary">Unsaved changes to {name}</span>
                <Button onClick={discard}>Discard</Button>
                <Button variant="primary" busy={saving} onClick={() => void save()}>
                  Save
                </Button>
              </div>
            )}
          </aside>
        </div>
      )}
      {editing && user && <EditUserModal workspaceId={workspaceId} baseId={baseId} user={user} onClose={() => setEditing(false)} />}
      <ConfirmModal
        isOpen={confirm === 'block'}
        title={`Block ${name}?`}
        message={`${user?.email ?? 'This user'} is signed out everywhere and can’t sign in to any base of the workspace until you unblock this user.`}
        confirmLabel="Block user"
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          run('block');
        }}
      />
      <ConfirmModal
        isOpen={confirm === 'close'}
        title="Discard your changes?"
        message={`The changes to the apps and roles of ${name} are not saved.`}
        confirmLabel="Discard changes"
        onClose={() => setConfirm(null)}
        onConfirm={onClose}
      />
      <ConfirmModal
        isOpen={confirm === 'delete'}
        title={`Delete ${name}?`}
        message="The account is deleted from every base of the workspace. Records they created stay. This can’t be undone."
        confirmLabel="Delete user"
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          m.remove.mutate(userId, {
            onSuccess: () => {
              toast.success('User deleted');
              onClose();
            },
            onError: (e) => toast.error((e as Error).message),
          });
        }}
      />
    </>
  );
};

/** One line on what a user can do in an app */
const summaryText = (s: AppUserBaseSummary) => {
  if (!s.access) return 'No access to this app';
  if (s.read_write === 0 && s.read_only === 0) return 'No tables';
  const parts = [];
  if (s.read_write) parts.push(`Read and write ${s.read_write} table${s.read_write === 1 ? '' : 's'}`);
  if (s.read_only) parts.push(`${s.read_write ? 'read' : 'Read'} ${s.read_only}${s.read_write ? '' : ` table${s.read_only === 1 ? '' : 's'}`}`);
  return parts.join(', ') + (s.own ? ' (some only their own rows)' : '');
};

// Workspace App users › What this user can do: per base, from the rules of the roles they hold there
const UserSummarySection: React.FC<{ workspaceId: string; userId: string }> = ({ workspaceId, userId }) => {
  const { data, isLoading, error } = useUserSummary(workspaceId, userId);
  const { data: wsStatus } = useWorkspaceAppAuth(workspaceId);
  const apiOff = (wsStatus?.bases ?? []).filter((b) => !b.api_on);
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className={capsClass}>What this user can do</h3>
      {error && <ErrorNote error={error} />}
      {isLoading ? (
        <Loading />
      ) : (
        <ul className="flex flex-col gap-1.5" aria-label="What this user can do">
          {(data ?? []).map((s) => (
            <li key={s.base_id} className="text-sm text-secondary">
              <b>{s.title}:</b> <span className={s.access ? '' : 'text-warning-700'}>{summaryText(s)}</span>
            </li>
          ))}
          {apiOff.map((b) => (
            <li key={b.base_id} className="text-sm text-secondary">
              <b>{b.title}:</b> API off
            </li>
          ))}
          {!data?.length && !apiOff.length && <li className="text-sm text-secondary">No base of this workspace has its API on.</li>}
        </ul>
      )}
    </section>
  );
};

/** A label with several controls under it */
const Group: React.FC<{ label: string; hint?: React.ReactNode; children: React.ReactNode }> = ({ label, hint, children }) => (
  <div role="group" aria-label={label} className="flex flex-col gap-1.5">
    <span className="text-sm font-medium text-primary">{label}</span>
    {children}
    {hint && <p className="text-xs text-gray-600">{hint}</p>}
  </div>
);

const ATTRIBUTE_COLUMNS = ['', '', 'grid-cols-2', 'grid-cols-3'];

/** Inputs for the custom attributes of the user profile (screen 3b) */
const AttributeInputs: React.FC<{ attributes: UserAttribute[]; values: Record<string, string[]>; hint?: string; onChange: (v: Record<string, string[]>) => void }> = ({
  attributes,
  values,
  hint,
  onChange,
}) => (
  <div className={`grid gap-4 ${ATTRIBUTE_COLUMNS[Math.min(attributes.length, 3)]}`}>
    {attributes.map((a) => {
      const v = values[a.name] ?? [];
      const set = (next: string[]) => onChange({ ...values, [a.name]: next.filter((x) => x !== '') });
      return (
        <Field key={a.name} label={`${a.name}${a.required ? ' *' : ''}`} hint={[(a.max_values ?? 1) > 1 && `Up to ${a.max_values}, separated by commas.`, hint].filter(Boolean).join(' ')}>
          {a.options?.length ? (
            <select className={selectClass} value={v[0] ?? ''} onChange={(e) => set([e.target.value])}>
              <option value="">—</option>
              {a.options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          ) : (
            <input
              className={inputClass}
              maxLength={a.max_length}
              value={v.join(', ')}
              onChange={(e) => set((a.max_values ?? 1) > 1 ? e.target.value.split(',').map((x) => x.trim()) : [e.target.value])}
            />
          )}
        </Field>
      );
    })}
  </div>
);

const MAX_EMAILS = 50;
/** Emails sent in one request: each takes a moment, and a request must end within 30 seconds */
const EMAILS_PER_REQUEST = 10;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The emails in a pasted list, each once whatever its case */
const splitEmails = (text: string) => {
  const seen = new Map<string, string>();
  for (const e of text.split(/[\s,;]+/)) if (e && !seen.has(e.toLowerCase())) seen.set(e.toLowerCase(), e);
  return [...seen.values()];
};

const RESULT: Record<CreateAppUserResult['status'], { label: string; tone: Tone }> = {
  added: { label: 'Added', tone: 'green' },
  exists: { label: 'Already exists', tone: 'gray' },
  failed: { label: 'Not added', tone: 'red' },
};

const AddResults: React.FC<{ results: CreateAppUserResult[]; total: number; invite: boolean }> = ({ results, total, invite }) => {
  const count = (s: CreateAppUserResult['status']) => results.filter((r) => r.status === s).length;
  return (
    <>
      <p role="status" className="text-sm text-primary">
        {results.length < total
          ? `${results.length} of ${total} done. Keep this window open.`
          : `${count('added')} added, ${count('exists')} already existed, ${count('failed')} not added.`}
      </p>
      <div className="overflow-x-auto">
        <table aria-label="Results" className={bleedTableClass}>
          <thead>
            <tr>
              <th className="w-[70%]">Email</th>
              <th className="w-[30%] text-right">Result</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.email}>
                <td className="break-all">
                  {r.email}
                  {r.status === 'failed' && <span className="block text-xs text-red-700">{r.message}</span>}
                  {r.email_failed && (
                    <span className="block text-xs text-warning-700">
                      {invite ? 'The invite could not be sent. Open the user to send it again.' : 'The welcome email could not be sent.'}
                    </span>
                  )}
                </td>
                <td className="text-right">
                  <Badge tone={RESULT[r.status].tone}>{RESULT[r.status].label}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {results.length === total && count('exists') > 0 && (
        <p className="text-xs text-gray-600">Users who already existed were not changed: their roles and apps are as before.</p>
      )}
    </>
  );
};

const AddUserModal: React.FC<{ baseId: string; workspaceId: string; baseTitle: string; workspaceTitle: string; onClose: () => void; onAdded: (u: AppUser) => void }> = ({
  baseId,
  workspaceId,
  baseTitle,
  workspaceTitle,
  onClose,
  onAdded,
}) => {
  const workspaceMode = !baseId;
  const { ws, defaultRoles, redirects } = useWorkspaceSettings(workspaceId, baseId);
  const roleNames = useRoleNames(workspaceId, baseId);
  const { data: wsStatus } = useWorkspaceAppAuth(workspaceMode ? workspaceId : undefined);
  const { create, createMany } = useAppUserMutations(workspaceId, baseId);
  const toast = useToast();
  const [invite, setInvite] = useState(true);
  const [many, setMany] = useState(false);
  const [list, setList] = useState('');
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState<CreateAppUserResult[] | null>(null);
  const [email, setEmail] = useState('');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [password, setPassword] = useState('');
  const [attrs, setAttrs] = useState<Record<string, string[]>>({});
  const [roles, setRoles] = useState<string[] | null>(null);
  const [apps, setApps] = useState<string[]>([]);

  // The invite opens the app picked, else the first app chosen that has an address, else the first of the workspace
  const { data: allLinks = [] } = useEmailLinks(workspaceId, baseId);
  const [linkBase, setLinkBase] = useState('');
  const links = allLinks.map((l) => ({ ...l, access: !workspaceMode || ws?.app_access === 'every_app' || apps.includes(l.base_id) }));
  const byApp = apps.map((id) => links.find((l) => l.base_id === id)).find(Boolean);
  const link = links.find((l) => l.base_id === linkBase) ?? byApp ?? links[0];

  const profile = ws?.user_profile;
  const minLength = ws?.min_password_length ?? 8;
  // In the workspace the server finds a base with a redirect address for the invite link
  const noRedirect = !workspaceMode && invite && redirects === 0;
  const chosenRoles = roles ?? defaultRoles ?? [];
  const emails = splitEmails(list);
  const badEmails = emails.filter((e) => !EMAIL_PATTERN.test(e));
  const listError =
    emails.length > MAX_EMAILS
      ? `At most ${MAX_EMAILS} at a time: this list has ${emails.length}.`
      : badEmails.length
        ? `Not an email address: ${badEmails.slice(0, 3).join(', ')}${badEmails.length > 3 ? ` and ${badEmails.length - 3} more` : ''}`
        : undefined;
  // A list has no names, so it can't be used where they are required
  const namesRequired = !!(profile?.first_name_required || profile?.last_name_required);
  // For a list, only what every user must have: one value for everyone rarely fits the rest
  const attributes = (profile?.attributes ?? []).filter((a) => !many || a.required);
  const chosenAttrs = Object.fromEntries(Object.entries(attrs).filter(([k]) => attributes.some((a) => a.name === k)));
  const missing =
    (many
      ? !emails.length || !!listError || namesRequired
      : !EMAIL_PATTERN.test(email.trim()) || (profile?.first_name_required && !first.trim()) || (profile?.last_name_required && !last.trim())) ||
    attributes.some((a) => a.required && !(attrs[a.name] ?? []).length) ||
    (!invite && password.length < minLength);

  const shared = {
    attributes: Object.keys(chosenAttrs).length ? chosenAttrs : undefined,
    password: invite ? undefined : password,
    invite,
    ...(workspaceMode ? { base_ids: apps } : { base_id: baseId }),
    ...(workspaceMode && invite && link ? { link_base_id: link.base_id } : {}),
    roles: chosenRoles,
  };

  const submitMany = async () => {
    setSending(true);
    let done: CreateAppUserResult[] = [];
    setResults(done);
    try {
      for (let i = 0; i < emails.length; i += EMAILS_PER_REQUEST) {
        const { results: part } = await createMany.mutateAsync({ ...shared, emails: emails.slice(i, i + EMAILS_PER_REQUEST) });
        done = [...done, ...part];
        setResults(done);
      }
    } catch (e) {
      // What refuses one request would refuse the next, so the rest is not sent
      const message = (e as Error).message;
      setResults([...done, ...emails.slice(done.length).map((x) => ({ email: x, status: 'failed' as const, message }))]);
    } finally {
      setSending(false);
    }
  };
  const failed = (results ?? []).filter((r) => r.status === 'failed');
  const retry = () => {
    setList(failed.map((r) => r.email).join(', '));
    setResults(null);
  };

  const submitOne = () =>
    create.mutate(
      {
        ...shared,
        email: email.trim(),
        first_name: first.trim() || undefined,
        last_name: last.trim() || undefined,
      },
      {
        onSuccess: (u) => {
          if (invite && u.last_email?.status === 'failed') toast.error(`${u.email} was added, but the invite could not be sent. Send it again.`);
          else if (u.last_email?.status === 'failed') toast.error(`${u.email} was added, but the welcome email could not be sent.`);
          else toast.success(invite ? `Invite queued for ${u.email}` : `${u.email} added`);
          onAdded(u);
        },
        onError: (e) => toast.error((e as Error).message),
      },
    );

  return (
    <Modal
      open
      title={many ? 'Add app users' : 'Add an app user'}
      subtitle={`One account for every base in ${workspaceTitle}.`}
      icon={<UserPlus />}
      onClose={() => !sending && onClose()}
      footer={
        results ? (
          <>
            {failed.length > 0 && !sending && <Button onClick={retry}>Try the failed ones again</Button>}
            <Button variant="primary" busy={sending} onClick={onClose}>
              Done
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" busy={create.isPending} disabled={!!missing || !!noRedirect} onClick={many ? () => void submitMany() : submitOne}>
              {many
                ? `${invite ? 'Send' : 'Add'} ${emails.length || ''} ${invite ? 'invite' : 'user'}${emails.length === 1 ? '' : 's'}`.replace('  ', ' ')
                : invite
                  ? 'Send invite'
                  : 'Add user'}
            </Button>
          </>
        )
      }
    >
      {results ? (
        <AddResults results={results} total={emails.length} invite={invite} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <ChoiceCard name="count" label="One user" hint="With their name." checked={!many} onSelect={() => setMany(false)} />
            <ChoiceCard name="count" label="Several users" hint={`Up to ${MAX_EMAILS} emails, with the same roles.`} checked={many} onSelect={() => setMany(true)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                [true, 'Invite by email', 'They choose their own password from the email.'],
                [false, 'Set a password', 'You give them the password: the welcome email doesn’t contain it.'],
              ] as const
            ).map(([value, label, hint]) => (
              <ChoiceCard key={label} name="mode" label={label} hint={hint} checked={invite === value} onSelect={() => setInvite(value)} />
            ))}
          </div>
          {noRedirect && (
            <Note>Add a redirect address on Login settings › This base first: the invite link opens it.</Note>
          )}
          {many ? (
            <>
              {namesRequired && <Note>This workspace requires a name for every user, so add them one at a time.</Note>}
              <Field label="Emails *" hint={`Separated by commas, spaces or new lines.${emails.length ? ` ${emails.length} so far.` : ''}`} error={listError}>
                <textarea autoFocus className={`${inputClass} h-[82.5px]! py-2.5`} value={list} onChange={(e) => setList(e.target.value)} />
              </Field>
            </>
          ) : (
            <>
              <Field label="Email *">
                <input autoFocus type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label={`First name${profile?.first_name_required ? ' *' : ''}`}>
                  <input className={inputClass} value={first} onChange={(e) => setFirst(e.target.value)} />
                </Field>
                <Field label={`Last name${profile?.last_name_required ? ' *' : ''}`}>
                  <input className={inputClass} value={last} onChange={(e) => setLast(e.target.value)} />
                </Field>
              </div>
            </>
          )}
          {!invite && (
            <Field label="Password *" hint={`At least ${minLength} characters${ws?.require_letter_and_digit ? ', with a letter and a digit' : ''}.`}>
              <input type="password" autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          {many && !invite && (
            <Note>Everyone gets this same password, so any of them can sign in as another until they change it. Use invites for real users.</Note>
          )}
          {attributes.length > 0 && (
            <AttributeInputs attributes={attributes} values={attrs} hint={many ? 'The same value for everyone on the list.' : undefined} onChange={setAttrs} />
          )}
          <Group
            label={workspaceMode ? 'Roles' : `Roles on ${baseTitle}`}
            hint={workspaceMode && roleNames.length > 0 && 'Apply to every base; each base’s rules set what they allow there.'}
          >
            {roleNames.length === 0 ? (
              <p className="text-sm text-secondary">Only Authenticated. Add custom roles on Roles & rules.</p>
            ) : (
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {roleNames.map((r) => (
                  <Check
                    key={r.name}
                    checked={chosenRoles.includes(r.name)}
                    onChange={(on) => setRoles(on ? [...chosenRoles, r.name] : chosenRoles.filter((x) => x !== r.name))}
                  >
                    {r.name}
                  </Check>
                ))}
              </div>
            )}
          </Group>
          {workspaceMode && (
            <Group label="Apps they can use" hint={ws?.app_access === 'every_app' ? 'App access is “Every app”: this counts once you change it.' : 'None until chosen.'}>
              <div className="flex flex-wrap gap-2">
                {(wsStatus?.bases ?? []).map((b) => {
                  const on = apps.includes(b.base_id);
                  return (
                    <button
                      key={b.base_id}
                      type="button"
                      aria-pressed={on}
                      disabled={!b.api_on}
                      onClick={() => setApps(on ? apps.filter((x) => x !== b.base_id) : [...apps, b.base_id])}
                      className={`rounded-full border px-3 py-[4px] text-sm transition-colors disabled:cursor-not-allowed ${focusClass} ${
                        on ? `border-brand-400 ${tintClass} text-green-700` : 'bg-card text-gray-600 enabled:hover:bg-gray-50'
                      }`}
                    >
                      {b.title}
                      {!b.api_on && ' (API off)'}
                    </button>
                  );
                })}
              </div>
            </Group>
          )}
          {invite && <EmailLinkPicker links={links} value={link} onPick={setLinkBase} />}
        </>
      )}
    </Modal>
  );
};

const EditUserModal: React.FC<{ workspaceId: string; baseId: string; user: AppUserDetail; onClose: () => void }> = ({ workspaceId, baseId, user, onClose }) => {
  const { ws: settings } = useWorkspaceSettings(workspaceId, baseId);
  const { update } = useAppUserMutations(workspaceId, baseId);
  const toast = useToast();
  const [email, setEmail] = useState(user.email);
  const [first, setFirst] = useState(user.first_name ?? '');
  const [last, setLast] = useState(user.last_name ?? '');
  const [attrs, setAttrs] = useState<Record<string, string[]>>(user.attributes ?? {});
  const submit = () =>
    update.mutate(
      {
        id: user.id,
        req: {
          email: email.trim() !== user.email ? email.trim() : undefined,
          first_name: first.trim(),
          last_name: last.trim(),
          attributes: attrs,
        },
      },
      {
        onSuccess: () => {
          toast.success('User saved');
          onClose();
        },
        onError: (e) => toast.error((e as Error).message),
      },
    );
  return (
    <Modal
      open
      title="Edit user"
      subtitle={user.email}
      icon={<UserPen />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={update.isPending} disabled={!email.trim()} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <>
        <Field label="Email *" hint="The user signs in with the new address from now on.">
          <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="First name">
            <input className={inputClass} value={first} onChange={(e) => setFirst(e.target.value)} />
          </Field>
          <Field label="Last name">
            <input className={inputClass} value={last} onChange={(e) => setLast(e.target.value)} />
          </Field>
        </div>
        {settings && settings.user_profile.attributes.length > 0 && <AttributeInputs attributes={settings.user_profile.attributes} values={attrs} onChange={setAttrs} />}
      </>
    </Modal>
  );
};

export default UsersScreen;
