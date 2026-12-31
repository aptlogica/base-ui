// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Info, Mail, Plus, RotateCcw, Trash2, UserPen } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import {
  useLoginSettings,
  useSaveLoginSettings,
  useSaveWorkspaceLoginSettings,
  useWorkspaceAppAuth,
  useWorkspaceLoginSettings,
  useWorkspaceRoles,
} from '../../../hooks/useDeveloper';
import type {
  AppAuthStatus,
  BaseLoginSettings,
  EmailTemplate,
  EmailTemplateKind,
  EmailTemplateUpdate,
  TokenUserField,
  UpdateWorkspaceLoginSettings,
  UserAttribute,
  WorkspaceLoginSettings,
} from '../../../types/developer';
import {
  Badge,
  Button,
  Card,
  Check,
  Columns,
  ErrorNote,
  Field,
  Loading,
  Modal,
  Note,
  SaveBar,
  Screen,
  SettingPair,
  SettingRow,
  Tabs,
  Toggle,
  capsClass,
  iconButtonClass,
  inputClass,
  linkClass,
  selectClass,
  tableClass,
} from './ui';
import { AppAccessCard } from './AppAccessCard';

type Tab = 'signin' | 'emails' | 'profile' | 'base' | 'origins';

/** The settings moved from each base to the workspace */
const SHARED_KEYS = ['allowed_origins', 'default_roles', 'anonymous_for_signed_in'] as const;

const TEMPLATE_TITLES: Record<EmailTemplateKind, { title: string; when: string }> = {
  verify_email: { title: 'Verify email', when: 'Sent after sign-up when email verification is on.' },
  reset_password: { title: 'Reset password', when: 'Sent when a user asks to reset their password, or you send a reset.' },
  welcome: { title: 'Welcome', when: 'Sent once a user confirms their email after sign-up, or when you add a user with a password.' },
  invite: { title: 'Invite', when: 'Sent when you invite a user from App users.' },
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const TOKEN_FIELDS: { field: TokenUserField; label: string }[] = [
  { field: 'email', label: 'Email' },
  { field: 'email_verified', label: 'Email verified' },
  { field: 'username', label: 'Username' },
  { field: 'name', label: 'Full name' },
  { field: 'given_name', label: 'First name' },
  { field: 'family_name', label: 'Last name' },
];

const ATTRIBUTE = 'attribute:';

/** The details in the token, without custom attributes that are no longer in the user profile */
const tokenFields = (ws: WorkspaceLoginSettings) =>
  ws.token_user_fields.filter((f) => !f.startsWith(ATTRIBUTE) || ws.user_profile.attributes.some((a) => ATTRIBUTE + a.name === f)).sort();

// Developer › Login settings. Sign-in, emails and the user profile are the workspace's (one app login for every
// base). With a base: its redirect addresses, and its allowed origins until the workspace sets them for every
// base. Without a base (the workspace Developer): also the settings moved from each base, and each base's
// redirect addresses. One Save sends the parts changed.
const LoginSettingsScreen: React.FC<{ baseId: string; workspaceId: string; status?: AppAuthStatus; workspaceTitle?: string }> = ({
  baseId,
  workspaceId,
  status,
  workspaceTitle,
}) => {
  const workspaceMode = !baseId;
  const baseQuery = useLoginSettings(baseId);
  const wsQuery = useWorkspaceLoginSettings(workspaceMode ? workspaceId : '');
  const { isLoading, error, refetch } = workspaceMode ? wsQuery : baseQuery;
  const serverWs = workspaceMode ? wsQuery.data : baseQuery.data?.workspace;
  const serverBase = workspaceMode ? undefined : baseQuery.data?.base;
  const save = useSaveLoginSettings(baseId, workspaceId);
  const saveWs = useSaveWorkspaceLoginSettings(workspaceId);
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(workspaceMode && params.get('tab') === 'origins' ? 'origins' : 'signin');
  const [ws, setWs] = useState<WorkspaceLoginSettings | null>(null);
  const [base, setBase] = useState<BaseLoginSettings | null>(null);
  const [resets, setResets] = useState<Set<EmailTemplateKind>>(new Set());
  const title = workspaceTitle ?? status?.workspace_title ?? 'this workspace';
  const workspaceLogin = `/workspace/${workspaceId}/developer/login`;

  useEffect(() => {
    if (serverWs) {
      setWs(structuredClone(serverWs));
      setResets(new Set());
    }
  }, [serverWs]);
  useEffect(() => {
    if (serverBase) setBase(structuredClone(serverBase));
  }, [serverBase]);

  const workspacePatch = useMemo((): UpdateWorkspaceLoginSettings | undefined => {
    if (!serverWs || !ws) return undefined;
    const patch: UpdateWorkspaceLoginSettings = {};
    const keys = [
      'signup_enabled',
      'require_email_verification',
      'sender_name',
      'verify_invited_users',
      'verify_added_users',
      'invite_link_days',
      'verify_link_days',
      'reset_link_hours',
      'min_password_length',
      'require_letter_and_digit',
      'lockout_failures',
      'session_days',
      'max_devices',
      'access_token_minutes',
      'token_roles',
    ] as const;
    for (const k of keys) if (!same(ws[k], serverWs[k])) (patch as Record<string, unknown>)[k] = ws[k];
    if (!same(tokenFields(ws), [...serverWs.token_user_fields].sort())) patch.token_user_fields = tokenFields(ws);
    // Settings moved from each base: only here, and all three together
    if (workspaceMode && SHARED_KEYS.some((k) => !same(ws[k], serverWs[k]))) {
      patch.allowed_origins = ws.allowed_origins.filter(Boolean);
      patch.default_roles = ws.default_roles;
      patch.anonymous_for_signed_in = ws.anonymous_for_signed_in;
    }
    if (!same(ws.user_profile, serverWs.user_profile)) patch.user_profile = ws.user_profile;
    const templates: EmailTemplateUpdate[] = [];
    for (const t of ws.templates) {
      const before = serverWs.templates.find((x) => x.kind === t.kind);
      if (resets.has(t.kind)) templates.push({ kind: t.kind, subject: '', body_html: '', reset: true });
      else if (!before || before.subject !== t.subject || before.body_html !== t.body_html)
        templates.push({ kind: t.kind, subject: t.subject, body_html: t.body_html });
    }
    if (templates.length) patch.templates = templates;
    return Object.keys(patch).length ? patch : undefined;
  }, [serverWs, ws, resets, workspaceMode]);

  const basePatch = useMemo(() => {
    if (!serverBase || !base) return undefined;
    const patch: Partial<BaseLoginSettings> = {};
    if (!same(base.redirect_urls, serverBase.redirect_urls)) patch.redirect_urls = base.redirect_urls.filter(Boolean);
    // Once the workspace sets allowed origins for every base, the base can't (409 set_for_workspace)
    if (!serverWs?.shared_saved && !same(base.allowed_origins, serverBase.allowed_origins)) patch.allowed_origins = base.allowed_origins.filter(Boolean);
    return Object.keys(patch).length ? patch : undefined;
  }, [serverBase, base, serverWs?.shared_saved]);

  const dirty = !!workspacePatch || !!basePatch;
  const saving = save.isPending || saveWs.isPending;

  const onSave = () => {
    const done = { onSuccess: () => toast.success('Login settings saved'), onError: (e: unknown) => toast.error((e as Error).message) };
    if (workspaceMode) {
      if (workspacePatch) saveWs.mutate(workspacePatch, done);
    } else save.mutate({ workspace: workspacePatch, base: basePatch }, done);
  };
  const onDiscard = () => {
    if (serverWs) setWs(structuredClone(serverWs));
    if (serverBase) setBase(structuredClone(serverBase));
    setResets(new Set());
  };

  const setW = <K extends keyof WorkspaceLoginSettings>(k: K, v: WorkspaceLoginSettings[K]) => setWs((cur) => (cur ? { ...cur, [k]: v } : cur));

  const tabs: { key: Tab; label: string }[] = [
    { key: 'signin', label: 'Sign-in & security' },
    { key: 'emails', label: 'Emails' },
    { key: 'profile', label: 'User profile' },
    workspaceMode ? { key: 'origins', label: 'Redirects & origins' } : { key: 'base', label: 'This base' },
  ];

  return (
    <Screen title="Login settings" intro="How app users sign up and sign in, the emails they get and what their profile holds.">
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {isLoading || !ws || (!workspaceMode && !base) ? (
        !error && <Loading />
      ) : (
        <>
          <Tabs<Tab> tabs={tabs} value={tab} onChange={setTab} />
          {tab !== 'base' && tab !== 'origins' && (
            <Note tone="blue" icon={<Info className="w-4 h-4 shrink-0" />}>
              These settings apply to every base in <b>{title}</b>
              {status && status.app_login.other_bases_on > 0
                ? ` (${status.app_login.other_bases_on} other base${status.app_login.other_bases_on === 1 ? '' : 's'} use app login)`
                : ''}
              : app users have one account for the whole workspace.
            </Note>
          )}

          {tab === 'signin' && (
            <>
              {/* Saved on its own: a stricter value is confirmed first. From the server's copy, so a running job shows. */}
              <AppAccessCard baseId={baseId} workspaceId={workspaceId} value={serverWs?.app_access ?? 'every_app'} job={serverWs?.access_job} />
              {workspaceMode && <DefaultRolesCard workspaceId={workspaceId} ws={ws} saved={!!serverWs?.shared_saved} set={setW} />}
              <SignInTab ws={ws} set={setW} />
              <TokenCard ws={ws} rolesSaved={!!serverWs?.token_roles} set={setW} />
            </>
          )}
          {tab === 'emails' && (
            <EmailsTab
              ws={ws}
              resets={resets}
              set={setW}
              onTemplate={(t) => {
                setWs((cur) => (cur ? { ...cur, templates: cur.templates.map((x) => (x.kind === t.kind ? t : x)) } : cur));
                setResets((r) => {
                  const n = new Set(r);
                  n.delete(t.kind);
                  return n;
                });
              }}
              onReset={(kind) => {
                const original = serverWs?.templates.find((x) => x.kind === kind);
                setResets((r) => new Set(r).add(kind));
                if (original) setWs((cur) => (cur ? { ...cur, templates: cur.templates.map((x) => (x.kind === kind ? { ...original, custom: false } : x)) } : cur));
              }}
            />
          )}
          {tab === 'profile' && <ProfileTab profile={ws.user_profile} onChange={(p) => setW('user_profile', p)} />}
          {tab === 'base' && base && (
            <BaseTab
              base={base}
              baseTitle={status?.base_title ?? 'this base'}
              saved={serverBase ?? base}
              originsSetForWorkspace={!!serverWs?.shared_saved}
              onWorkspace={() => navigate(`${workspaceLogin}?tab=origins`)}
              onChange={setBase}
            />
          )}
          {tab === 'origins' && (
            <OriginsTab workspaceId={workspaceId} ws={ws} saved={!!serverWs?.shared_saved} savedOrigins={serverWs?.allowed_origins ?? []} set={setW} />
          )}

          {dirty && (
            <SaveBar
              text={`Unsaved changes${workspacePatch && basePatch ? ' to the workspace and this base' : workspacePatch ? ' to the workspace' : ' to this base'}`}
              busy={saving}
              onSave={onSave}
              onDiscard={onDiscard}
            />
          )}
        </>
      )}
    </Screen>
  );
};

/** Until the workspace saves the settings moved from each base, each base keeps its own; this says so */
const NotSavedNote: React.FC<{ saved: boolean }> = ({ saved }) =>
  saved ? null : (
    <Note tone="amber">
      Each base still uses its own value. The values below are proposed from the bases; saving them here applies them to every base, together
      with the other settings moved from each base.
    </Note>
  );

// Workspace Login settings › Default roles: what new users get, and whether Anonymous' rules count for them too
const DefaultRolesCard: React.FC<{
  workspaceId: string;
  ws: WorkspaceLoginSettings;
  saved: boolean;
  set: <K extends keyof WorkspaceLoginSettings>(k: K, v: WorkspaceLoginSettings[K]) => void;
}> = ({ workspaceId, ws, saved, set }) => {
  const { data: roles } = useWorkspaceRoles(workspaceId);
  const names = (roles?.roles ?? []).map((r) => r.name);
  return (
    <Card title="Default roles" intro="For every base of the workspace. Roles are one list: Roles & rules sets what each role may do in each base.">
      <NotSavedNote saved={saved} />
      <SettingPair>
          <SettingRow bare label="New users get" hint="Given in every app when someone signs up or is added. Users who already have an account keep their roles.">
            {names.length === 0 ? (
              <span className="text-sm text-secondary">Only Authenticated. Add roles on Roles & rules.</span>
            ) : (
              <div className="flex flex-col gap-1.5">
                {names.map((n) => (
                  <Check
                    key={n}
                    label={`New users get ${n}`}
                    checked={ws.default_roles.includes(n)}
                    onChange={(on) => set('default_roles', on ? [...ws.default_roles, n] : ws.default_roles.filter((x) => x !== n))}
                  >
                    {n}
                  </Check>
                ))}
              </div>
            )}
          </SettingRow>
          <SettingRow
            bare
            label="Anonymous rules also apply to signed-in users"
            hint="On: a signed-in user can do everything Anonymous can, plus what their roles give. Off: only their roles count."
          >
            <Toggle label="Anonymous rules also apply to signed-in users" checked={ws.anonymous_for_signed_in} onChange={(v) => set('anonymous_for_signed_in', v)} />
          </SettingRow>
      </SettingPair>
    </Card>
  );
};

// Workspace Login settings › Redirects & origins: allowed origins for every base, and each base's redirect addresses
const OriginsTab: React.FC<{
  workspaceId: string;
  ws: WorkspaceLoginSettings;
  saved: boolean;
  savedOrigins: string[];
  set: <K extends keyof WorkspaceLoginSettings>(k: K, v: WorkspaceLoginSettings[K]) => void;
}> = ({ workspaceId, ws, saved, savedOrigins, set }) => (
  <>
    <Columns>
      <Card
        title={
          <>
            Allowed origins <Badge tone="blue">Moved from each base</Badge>
          </>
        }
        intro={`For every base of the workspace. ${ORIGINS_INTRO}`}
      >
        <NotSavedNote saved={saved} />
        <UrlList
          label="Origin"
          values={ws.allowed_origins}
          saved={savedOrigins}
          placeholder="https://app.example.com"
          check={checkOrigin}
          onChange={(v) => set('allowed_origins', v)}
        />
      </Card>
      <BaseRedirects workspaceId={workspaceId} />
    </Columns>
    <p className="text-xs text-gray-600">http:// is allowed only for localhost. Add a redirect address before inviting users: the invite link opens it.</p>
  </>
);

/** Redirect addresses stay per base: pick a base, change its list, save it on its own */
const BaseRedirects: React.FC<{ workspaceId: string }> = ({ workspaceId }) => {
  const { data: wsStatus } = useWorkspaceAppAuth(workspaceId);
  const bases = (wsStatus?.bases ?? []).filter((b) => b.app_login === 'on');
  const [picked, setPicked] = useState('');
  const baseId = picked || bases[0]?.base_id || '';
  const { data } = useLoginSettings(baseId);
  const save = useSaveLoginSettings(baseId, workspaceId);
  const toast = useToast();
  const [urls, setUrls] = useState<string[] | null>(null);
  useEffect(() => setUrls(data ? [...data.base.redirect_urls] : null), [data]);
  const changed = !!data && !!urls && !same(urls, data.base.redirect_urls);

  return (
    <Card title="Redirect addresses" intro={`${REDIRECTS_INTRO} Each base keeps its own.`}>
      {bases.length === 0 ? (
        <p className="text-sm text-secondary">No base has app login on yet.</p>
      ) : (
        <>
          <select aria-label="Base" className={selectClass} value={baseId} onChange={(e) => setPicked(e.target.value)}>
            {bases.map((b) => (
              <option key={b.base_id} value={b.base_id}>
                {b.title}
              </option>
            ))}
          </select>
          {!urls ? (
            <Loading />
          ) : (
            <UrlList
              key={baseId}
              label="Redirect address"
              values={urls}
              saved={data?.base.redirect_urls ?? []}
              placeholder="https://app.example.com/auth/callback"
              emailAddress
              check={checkRedirect(data?.base.redirect_urls ?? [])}
              warn={warnRedirect}
              onChange={setUrls}
              actions={
                changed && (
                  <>
                    <Button onClick={() => setUrls([...(data?.base.redirect_urls ?? [])])}>Discard</Button>
                    <Button
                      variant="primary"
                      busy={save.isPending}
                      onClick={() =>
                        save.mutate(
                          { base: { redirect_urls: urls.filter(Boolean) } },
                          { onSuccess: () => toast.success('Redirect addresses saved'), onError: (e) => toast.error((e as Error).message) },
                        )
                      }
                    >
                      Save addresses
                    </Button>
                  </>
                )
              }
            />
          )}
        </>
      )}
    </Card>
  );
};

const NumberInput: React.FC<{ value: number; onChange: (v: number) => void; min: number; max: number; suffix?: string; label: string }> = ({
  value,
  onChange,
  min,
  max,
  suffix,
  label,
}) => (
  <span className="flex items-center gap-2">
    <input
      type="number"
      aria-label={label}
      className={`${inputClass} w-20!`}
      value={value}
      min={min}
      max={max}
      onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))}
    />
    {suffix && <span className="w-18 text-sm text-gray-600">{suffix}</span>}
  </span>
);

const SignInTab: React.FC<{ ws: WorkspaceLoginSettings; set: <K extends keyof WorkspaceLoginSettings>(k: K, v: WorkspaceLoginSettings[K]) => void }> = ({ ws, set }) => (
  <>
    <Card title="Sign-up">
      <SettingPair>
        <SettingRow bare label="Let people sign up" hint="Off: only users you add or invite on App users can sign in.">
          <Toggle label="Let people sign up" checked={ws.signup_enabled} onChange={(v) => set('signup_enabled', v)} />
        </SettingRow>
        <SettingRow bare label="Verify email before sign-in" hint="New users get a Verify email message and can sign in once they confirm.">
          <Toggle label="Verify email before sign-in" checked={ws.require_email_verification} onChange={(v) => set('require_email_verification', v)} />
        </SettingRow>
      </SettingPair>
    </Card>
    <Columns>
      <Card rows title="Passwords">
        <SettingRow label="Minimum length" hint="8 to 128 characters.">
          <NumberInput label="Minimum length" value={ws.min_password_length} min={8} max={128} suffix="characters" onChange={(v) => set('min_password_length', v)} />
        </SettingRow>
        <SettingRow label="Require a letter and a digit">
          <Toggle label="Require a letter and a digit" checked={ws.require_letter_and_digit} onChange={(v) => set('require_letter_and_digit', v)} />
        </SettingRow>
        <SettingRow label="Lock after failed sign-ins" hint="Locks the account for a while after this many wrong passwords. 0 turns it off.">
          <NumberInput label="Failed sign-ins" value={ws.lockout_failures} min={0} max={100} suffix="tries" onChange={(v) => set('lockout_failures', v)} />
        </SettingRow>
      </Card>
      <Card rows title="Sessions">
        <SettingRow label="Stay signed in for" hint="After this, users sign in again.">
          <NumberInput label="Session days" value={ws.session_days} min={1} max={365} suffix="days" onChange={(v) => set('session_days', v)} />
        </SettingRow>
        <SettingRow label="Devices per user" hint="Signing in on one more device signs out the oldest. 0 means no limit.">
          <NumberInput label="Devices per user" value={ws.max_devices} min={0} max={100} suffix="devices" onChange={(v) => set('max_devices', v)} />
        </SettingRow>
        <SettingRow label="Access token lifetime" hint="Short is safer; the SDK refreshes tokens on its own.">
          <NumberInput label="Access token minutes" value={ws.access_token_minutes} min={1} max={1440} suffix="minutes" onChange={(v) => set('access_token_minutes', v)} />
        </SettingRow>
      </Card>
    </Columns>
  </>
);

// What apps can read in the access token, and what /auth/userinfo answers. Rules are never in either.
const TokenCard: React.FC<{
  ws: WorkspaceLoginSettings;
  rolesSaved: boolean;
  set: <K extends keyof WorkspaceLoginSettings>(k: K, v: WorkspaceLoginSettings[K]) => void;
}> = ({ ws, rolesSaved, set }) => {
  const fields = tokenFields(ws);
  const box = (field: string, label: React.ReactNode, name: string) => (
    <Check
      key={field}
      label={`${name} in the access token`}
      checked={fields.includes(field)}
      onChange={(on) => set('token_user_fields', on ? [...fields, field] : fields.filter((f) => f !== field))}
    >
      {label}
    </Check>
  );
  return (
    <Card title="In the access token" intro="What apps can read about a user, in the token and from /auth/userinfo. The user ID is always there. Changes apply to tokens made after you save.">
      <SettingPair>
        <SettingRow bare label="User details" hint="An app that shows the user's name or email needs them on. Anyone who gets hold of a token can read them.">
          <div className="flex flex-col gap-1.5">
            {TOKEN_FIELDS.map((f) => box(f.field, f.label, f.label))}
            {ws.user_profile.attributes.map((a) => box(ATTRIBUTE + a.name, <span className="font-mono break-all">{a.name}</span>, a.name))}
          </div>
        </SettingRow>
        <SettingRow
          bare
          label="Roles"
          hint="The user's roles in the app. On: a role you give or take away counts once the app renews the user's token. Off: it counts at once."
        >
          <Toggle label="Roles in the access token" checked={ws.token_roles} onChange={(v) => set('token_roles', v)} />
        </SettingRow>
      </SettingPair>
      {ws.token_roles && !rolesSaved && (
        <Note>
          Users who are signed in now have no roles in their token yet. After you save, apps may refuse them until their token is renewed, which
          can take as long as the access token lifetime.
        </Note>
      )}
    </Card>
  );
};

const EmailsTab: React.FC<{
  ws: WorkspaceLoginSettings;
  resets: Set<EmailTemplateKind>;
  set: <K extends keyof WorkspaceLoginSettings>(k: K, v: WorkspaceLoginSettings[K]) => void;
  onTemplate: (t: EmailTemplate) => void;
  onReset: (k: EmailTemplateKind) => void;
}> = ({ ws, resets, set, onTemplate, onReset }) => {
  const [editing, setEditing] = useState<EmailTemplate | null>(null);
  return (
    <>
      <Card>
        <SettingRow bare label="Sender name" hint="Shown as the sender of every email to app users.">
          <input aria-label="Sender name" className={`${inputClass} w-70!`} value={ws.sender_name} maxLength={100} onChange={(e) => set('sender_name', e.target.value)} />
        </SettingRow>
      </Card>
      <Columns>
        <Card rows title="Email verification">
          <SettingRow label="Mark invited users as verified" hint="They opened the link in the email, so the address is theirs. Off: their email stays not verified after setting a password.">
            <Toggle label="Mark invited users as verified" checked={ws.verify_invited_users} onChange={(v) => set('verify_invited_users', v)} />
          </SettingRow>
          <SettingRow label="Mark added users as verified" hint="For users added with a password, here or by your server. They can sign in either way.">
            <Toggle label="Mark added users as verified" checked={ws.verify_added_users} onChange={(v) => set('verify_added_users', v)} />
          </SettingRow>
        </Card>
        <Card rows title="Link lifetimes">
          <SettingRow label="Invite" hint="1 to 30 days.">
            <NumberInput label="Invite link days" value={ws.invite_link_days} min={1} max={30} suffix="days" onChange={(v) => set('invite_link_days', v)} />
          </SettingRow>
          <SettingRow label="Verify email" hint="1 to 30 days.">
            <NumberInput label="Verification link days" value={ws.verify_link_days} min={1} max={30} suffix="days" onChange={(v) => set('verify_link_days', v)} />
          </SettingRow>
          <SettingRow label="Reset password" hint="1 to 72 hours. Short is safer.">
            <NumberInput label="Reset link hours" value={ws.reset_link_hours} min={1} max={72} suffix="hours" onChange={(v) => set('reset_link_hours', v)} />
          </SettingRow>
        </Card>
      </Columns>
      <Card title="Emails" intro="Use {{link}}, {{first_name}}, {{workspace}} and {{expires_in}} (how long the link works) in the text.">
        <ul className="flex flex-col">
          {ws.templates.map((t) => (
            <li key={t.kind} className="flex flex-wrap items-center gap-3 py-4 border-t">
              <div className="flex-[1_1_225px] min-w-0 flex flex-col gap-[2px]">
                <div className="flex flex-wrap items-center gap-1 text-sm font-medium text-primary">
                  {TEMPLATE_TITLES[t.kind]?.title ?? t.kind}
                  {t.custom && !resets.has(t.kind) ? <Badge tone="blue">Custom</Badge> : <Badge>Built-in</Badge>}
                </div>
                <div className="text-sm text-secondary truncate">{t.subject}</div>
                <div className="text-xs text-gray-600">{TEMPLATE_TITLES[t.kind]?.when}</div>
              </div>
              {t.custom && !resets.has(t.kind) && (
                <Button variant="ghost" icon={<RotateCcw className="w-4 h-4" />} onClick={() => onReset(t.kind)}>
                  Use built-in
                </Button>
              )}
              <Button onClick={() => setEditing(t)}>Edit</Button>
            </li>
          ))}
        </ul>
      </Card>
      {editing && (
        <TemplateModal
          template={editing}
          expiresIn={expiresIn(ws, editing.kind)}
          onClose={() => setEditing(null)}
          onApply={(t) => {
            onTemplate({ ...t, custom: true });
            setEditing(null);
          }}
        />
      )}
    </>
  );
};

/** What the server puts in {{expires_in}}; empty for an email without a link */
const expiresIn = (ws: WorkspaceLoginSettings, kind: EmailTemplateKind) => {
  if (kind === 'welcome') return '';
  const hours = kind === 'reset_password' ? ws.reset_link_hours : 24 * (kind === 'invite' ? ws.invite_link_days : ws.verify_link_days);
  const [n, unit] = hours % 24 === 0 ? [hours / 24, 'day'] : [hours, 'hour'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
};

/** The preview's text style, for an email that sets none of its own */
const PREVIEW_STYLE = '<style>body{margin:0;font:12px/18px Inter,Arial,sans-serif;color:#181D27}a{color:#067647}p{margin:0 0 9px}</style>';

const TemplateModal: React.FC<{ template: EmailTemplate; expiresIn: string; onClose: () => void; onApply: (t: EmailTemplate) => void }> = ({ template, expiresIn, onClose, onApply }) => {
  const [subject, setSubject] = useState(template.subject);
  const [body, setBody] = useState(template.body_html);
  const needsLink = template.kind !== 'welcome';
  const missingLink = needsLink && !body.includes('{{link}}');
  const preview = (s: string) => s.replaceAll('{{first_name}}', 'Maya').replaceAll('{{workspace}}', 'Acme').replaceAll('{{link}}', '#').replaceAll('{{expires_in}}', expiresIn);
  return (
    <Modal
      open
      title={TEMPLATE_TITLES[template.kind]?.title ?? template.kind}
      subtitle={TEMPLATE_TITLES[template.kind]?.when}
      icon={<Mail />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!subject.trim() || missingLink} onClick={() => onApply({ ...template, subject, body_html: body })}>
            Apply
          </Button>
        </>
      }
    >
      <>
        <Field label="Subject *">
          <input className={inputClass} value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field
          label="Text (HTML) *"
          hint={needsLink ? 'Keep {{link}}: it is the button the user clicks.' : undefined}
          error={missingLink ? 'Keep {{link}}: it is the button the user clicks.' : undefined}
        >
          <textarea className={`${inputClass} h-[97.5px]! py-2.5 font-mono`} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <div className="flex flex-col gap-2">
          <h3 className={capsClass}>Preview</h3>
          {/* White in both themes, as in a mail app */}
          <div className="rounded-xl border bg-white p-5 flex flex-col gap-3 text-sm text-[#181D27]">
            <strong className="font-semibold">{preview(subject)}</strong>
            {/* Stored HTML may come from another owner: a sandbox with no scripts, forms or same-origin access */}
            <iframe title="Email preview" sandbox="" className="w-full h-33 border-0" srcDoc={PREVIEW_STYLE + preview(body)} />
          </div>
        </div>
      </>
    </Modal>
  );
};

const emptyAttribute = (): UserAttribute => ({ name: '', required: false, signup: true });

// 3b: the profile app users fill in; it replaces the whole profile in the login service on Save
const ProfileTab: React.FC<{ profile: WorkspaceLoginSettings['user_profile']; onChange: (p: WorkspaceLoginSettings['user_profile']) => void }> = ({
  profile,
  onChange,
}) => {
  const [editing, setEditing] = useState<{ index: number; attr: UserAttribute } | null>(null);
  const names = profile.attributes.map((a) => a.name);
  return (
    <>
      <Card title="Standard fields" intro="Email is always required; it is the user’s sign-in name.">
        <SettingPair>
          <SettingRow bare label="First name required">
            <Toggle label="First name required" checked={profile.first_name_required} onChange={(v) => onChange({ ...profile, first_name_required: v })} />
          </SettingRow>
          <SettingRow bare label="Last name required">
            <Toggle label="Last name required" checked={profile.last_name_required} onChange={(v) => onChange({ ...profile, last_name_required: v })} />
          </SettingRow>
        </SettingPair>
      </Card>
      <Card
        title="Custom attributes"
        intro="Extra fields such as company or phone. Up to 50."
        actions={
          <Button
            icon={<Plus className="w-4 h-4" />}
            disabled={profile.attributes.length >= 50}
            onClick={() => setEditing({ index: -1, attr: emptyAttribute() })}
          >
            Add attribute
          </Button>
        }
      >
        {profile.attributes.length === 0 ? (
          <p className="text-sm text-secondary">No custom attributes.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableClass} min-w-[480px]`}>
              <thead>
                <tr>
                  <th className="w-[24%]">Name</th>
                  <th className="w-[14%]">Required</th>
                  <th className="w-[20%]">On sign-up form</th>
                  <th className="w-[26%]">Rules</th>
                  <th className="w-[16%]" />
                </tr>
              </thead>
              <tbody>
                {profile.attributes.map((a, i) => (
                  <tr key={a.name}>
                    <td className="font-mono break-all">{a.name}</td>
                    <td>{a.required ? 'Yes' : 'No'}</td>
                    <td>{a.signup ? 'Yes' : 'Admins only'}</td>
                    <td>
                      {[a.max_length && `max ${a.max_length} chars`, a.options?.length && `${a.options.length} options`, a.pattern && 'pattern', (a.max_values ?? 1) > 1 && `${a.max_values} values`]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </td>
                    <td>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          aria-label={`Remove ${a.name}`}
                          className={`${iconButtonClass} hover:text-red-600`}
                          onClick={() => onChange({ ...profile, attributes: profile.attributes.filter((_, j) => j !== i) })}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <Button variant="ghost" className="min-h-8! px-2.5!" onClick={() => setEditing({ index: i, attr: { ...a } })}>
                          Edit
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-gray-600">Removing an attribute removes its values from every user when you save.</p>
      </Card>
      {editing && (
        <AttributeModal
          attr={editing.attr}
          taken={names.filter((_, i) => i !== editing.index)}
          onClose={() => setEditing(null)}
          onApply={(attr) => {
            const attributes = [...profile.attributes];
            if (editing.index < 0) attributes.push(attr);
            else attributes[editing.index] = attr;
            onChange({ ...profile, attributes });
            setEditing(null);
          }}
        />
      )}
    </>
  );
};

const RESERVED = ['email', 'username', 'first_name', 'last_name', 'firstname', 'lastname', 'password', 'id'];

const AttributeModal: React.FC<{ attr: UserAttribute; taken: string[]; onClose: () => void; onApply: (a: UserAttribute) => void }> = ({ attr, taken, onClose, onApply }) => {
  const [a, setA] = useState<UserAttribute>(attr);
  const [options, setOptions] = useState((attr.options ?? []).join('\n'));
  const nameError = !a.name
    ? undefined
    : !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(a.name)
      ? 'Start with a letter, then letters, digits, _ . or - (up to 64).'
      : RESERVED.includes(a.name.toLowerCase()) || a.name.toLowerCase().startsWith('sereni')
        ? 'This name is kept for a standard field.'
        : taken.some((t) => t.toLowerCase() === a.name.toLowerCase())
          ? 'Another attribute has this name.'
          : undefined;
  let patternError: string | undefined;
  if (a.pattern) {
    try {
      new RegExp(a.pattern);
    } catch {
      patternError = 'Not a valid pattern.';
    }
  }
  const apply = () => {
    const opts = options
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean);
    onApply({
      ...a,
      options: opts.length ? opts : undefined,
      max_length: a.max_length || undefined,
      max_values: a.max_values && a.max_values > 1 ? a.max_values : undefined,
      pattern: a.pattern || undefined,
    });
  };
  return (
    <Modal
      open
      title={attr.name ? 'Edit attribute' : 'New attribute'}
      subtitle="An extra field on every app user."
      icon={<UserPen />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!a.name || !!nameError || !!patternError} onClick={apply}>
            Apply
          </Button>
        </>
      }
    >
      <>
        <Field label="Name *" hint="Used in the SDK and the API, e.g. company. Can’t be changed later without losing values." error={nameError}>
          <input autoFocus className={inputClass} value={a.name} onChange={(e) => setA({ ...a, name: e.target.value.trim() })} />
        </Field>
        <div className="flex gap-6">
          <Check checked={a.required} onChange={(required) => setA({ ...a, required })}>
            Required
          </Check>
          <Check checked={a.signup} onChange={(signup) => setA({ ...a, signup })}>
            On the sign-up form
          </Check>
        </div>
        {a.required && !a.signup && (
          <p className="text-xs text-warning-700">Required but not on the sign-up form: users can sign up, and you fill it in on App users.</p>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Max length">
            <input type="number" min={0} max={2000} className={inputClass} value={a.max_length ?? ''} onChange={(e) => setA({ ...a, max_length: Number(e.target.value) || undefined })} />
          </Field>
          <Field label="Values per user" hint="More than 1 for lists, e.g. tags.">
            <input type="number" min={1} max={50} className={inputClass} value={a.max_values ?? 1} onChange={(e) => setA({ ...a, max_values: Number(e.target.value) || 1 })} />
          </Field>
        </div>
        <Field label="Options" hint="One per line. Users must pick one of them. Leave empty for free text.">
          <textarea className={`${inputClass} h-23! py-2.5`} value={options} onChange={(e) => setOptions(e.target.value)} />
        </Field>
        <Field label="Pattern" hint="A regular expression the value must match." error={patternError}>
          <input className={inputClass} placeholder="^\+?[0-9 ]+$" value={a.pattern ?? ''} onChange={(e) => setA({ ...a, pattern: e.target.value })} />
        </Field>
      </>
    </Modal>
  );
};

const UrlList: React.FC<{
  values: string[];
  /** The list on the server: one of these stays in view when removed, until Save */
  saved: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  label: string;
  check: (v: string) => string | undefined;
  /** Something to know about a value that is allowed */
  warn?: (v: string) => string | undefined;
  /** The first address is the one links in emails open: marks it, and lets another take its place */
  emailAddress?: boolean;
  /** Buttons next to Add */
  actions?: React.ReactNode;
}> = ({ values, saved, onChange, placeholder, label, check, warn, emailAddress, actions }) => {
  const [taken, setTaken] = useState<string[]>([]);
  const removed = saved.filter((v) => taken.includes(v) && !values.includes(v));
  const remove = (i: number) => {
    setTaken((l) => [...l, values[i]]);
    onChange(values.filter((_, j) => j !== i));
  };
  const putBack = (v: string) => {
    const at = saved.indexOf(v);
    setTaken((l) => l.filter((x) => x !== v));
    onChange([...values.slice(0, at), v, ...values.slice(at)]);
  };
  return (
    <>
      {values.length + removed.length > 0 && (
        <div className="flex flex-col gap-2.5 min-w-0">
          {values.map((v, i) => {
            const err = v ? check(v) : undefined;
            return (
              <div key={i} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-[1_1_165px] min-w-0">
                    <input
                      aria-label={`${label} ${i + 1}`}
                      className={inputClass}
                      value={v}
                      placeholder={placeholder}
                      onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value.trim() : x)))}
                    />
                  </div>
                  {emailAddress && v && i === 0 && <Badge tone="green">Used in emails</Badge>}
                  {emailAddress && v && i > 0 && (
                    <Button variant="ghost" className="min-h-8! px-2!" onClick={() => onChange([v, ...values.filter((_, j) => j !== i)])}>
                      Use in emails
                    </Button>
                  )}
                  <button type="button" aria-label="Remove" className={`${iconButtonClass} hover:text-red-600`} onClick={() => remove(i)}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {err ? <span className="text-xs text-red-600">{err}</span> : v && warn?.(v) && <span className="text-xs text-warning-700">{warn(v)}</span>}
              </div>
            );
          })}
          {removed.map((v) => (
            <div key={v} className="flex flex-wrap items-center gap-2 min-h-10 text-sm text-gray-600">
              <span className="flex-[1_1_165px] min-w-0 break-words">
                <s>{v}</s> will be removed when you save
              </span>
              <Button variant="ghost" className="min-h-8! px-2!" onClick={() => putBack(v)}>
                Undo
              </Button>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button icon={<Plus className="w-4 h-4" />} disabled={values.length >= 20} onClick={() => onChange([...values, ''])}>
          Add
        </Button>
        {actions}
      </div>
    </>
  );
};

// http:// is only for the developer's own computer; an address saved before that rule keeps working, with a warning
const isInsecure = (v: string) => /^http:\/\//i.test(v) && !/^http:\/\/(localhost|[^\s/:]+\.localhost|127\.0\.0\.1|\[::1\])(:\d+)?([/?#]|$)/i.test(v);
const checkRedirect = (saved: string[]) => (v: string) => {
  if (!/^https?:\/\/[^\s/]+/.test(v)) return 'Start with https:// (http:// only for localhost)';
  return isInsecure(v) && !saved.includes(v) ? 'Use https://. http:// is allowed only for localhost.' : undefined;
};
const warnRedirect = (v: string) => (isInsecure(v) ? 'Not encrypted: others on the network can read the codes in these links. Change it to https://.' : undefined);

const REDIRECTS_INTRO =
  'The pages of your app that links in emails (verify, reset, invite) open. Emails sent from SereniBase use the first one; your app can ask for any other on the list.';
const ORIGINS_INTRO = 'Websites whose pages may call the API with a public key. Empty: every website may. Once you add one, every other website is refused. Apps on phones and servers are not affected.';

const checkOrigin = (v: string) => (/^https?:\/\/[^\s/]+$/.test(v) ? undefined : 'Scheme and host only, e.g. https://app.example.com');

const BaseTab: React.FC<{
  base: BaseLoginSettings;
  baseTitle: string;
  saved: BaseLoginSettings;
  originsSetForWorkspace: boolean;
  onWorkspace: () => void;
  onChange: (b: BaseLoginSettings) => void;
}> = ({ base, baseTitle, saved, originsSetForWorkspace, onWorkspace, onChange }) => (
  <Columns>
    <Card
      title="Redirect addresses"
      intro={`${REDIRECTS_INTRO} Only these addresses are allowed for ${baseTitle}.`}
    >
      <UrlList label="Redirect address" values={base.redirect_urls} saved={saved.redirect_urls} placeholder="https://app.example.com/auth/callback" emailAddress check={checkRedirect(saved.redirect_urls)} warn={warnRedirect} onChange={(v) => onChange({ ...base, redirect_urls: v })} />
      {base.redirect_urls.filter(Boolean).length === 0 && (
        <p className="text-xs text-warning-700">Add one before inviting users: the invite link opens it.</p>
      )}
    </Card>
    <Card title="Allowed origins" intro={ORIGINS_INTRO}>
      {originsSetForWorkspace ? (
        <>
          <p className="text-sm text-secondary">Set for every base of the workspace:</p>
          <ul className="flex flex-col gap-1 text-sm text-primary">
            {base.allowed_origins.length === 0 ? <li className="text-secondary">Any origin</li> : base.allowed_origins.map((o) => <li key={o}>{o}</li>)}
          </ul>
          <button type="button" className={`${linkClass} w-fit`} onClick={onWorkspace}>
            Change in the workspace Developer
          </button>
        </>
      ) : (
        <UrlList label="Origin" values={base.allowed_origins} saved={saved.allowed_origins} placeholder="https://app.example.com" check={checkOrigin} onChange={(v) => onChange({ ...base, allowed_origins: v })} />
      )}
    </Card>
  </Columns>
);

export default LoginSettingsScreen;
