// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Developer section: in-memory answers for VITE_DEVELOPER_MOCK=true, so every screen can be tried without
// sereni-base's app-auth routes or sereni-auth. One shared state per page load; it follows the server's rules
// closely enough to show each screen's states (show-once secret, pending grants, 403 decisions, ...).

import type {
  AccessTestRequest,
  AccessTestResult,
  ApiKey,
  ApiLogEntry,
  ApiLogFilter,
  ApiLogPage,
  AppAuthStatus,
  AppRole,
  AppRules,
  AppAccess,
  AppAccessImpact,
  AppUser,
  AppUserAction,
  AppUserDetail,
  AppUserEmail,
  AppUserPage,
  AppUserQuery,
  BaseLoginSettings,
  CreateApiKeyRequest,
  CreateAppUserRequest,
  CreatedApiKey,
  RuleCell,
  RuleChange,
  StorageSettings,
  UpdateAppUserRequest,
  UpdateBaseLoginSettings,
  UpdateStorageRequest,
  UpdateWorkspaceLoginSettings,
  WorkspaceLoginSettings,
} from '../types/developer';

/** Same shape as DeveloperApiError, without importing the service (it imports this file) */
class MockError extends Error {
  constructor(message: string, public readonly code?: string, public readonly status?: number) {
    super(message);
    this.name = 'DeveloperApiError';
  }
}

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const NONE: RuleCell = { read: 'none', write: 'none' };

// ---- State ----

const state = {
  on: false,
  synced: false,
  keys: [] as ApiKey[],
  workspace: {
    signup_enabled: true,
    require_email_verification: true,
    sender_name: 'Acme Workspace',
    verify_invited_users: true,
    invite_link_days: 7,
    verify_link_days: 7,
    reset_link_hours: 1,
    min_password_length: 8,
    require_letter_and_digit: true,
    lockout_failures: 5,
    session_days: 30,
    max_devices: 0,
    access_token_minutes: 15,
    templates: [
      { kind: 'verify_email', subject: 'Confirm your email for {{workspace}}', body_html: '<p>Hi {{first_name}},</p><p><a href="{{link}}">Confirm your email</a></p><p>The link works for {{expires_in}}.</p>', custom: false },
      { kind: 'reset_password', subject: 'Reset your {{workspace}} password', body_html: '<p><a href="{{link}}">Choose a new password</a></p><p>The link works for {{expires_in}}.</p>', custom: false },
      { kind: 'welcome', subject: 'Welcome to {{workspace}}', body_html: '<p>Hi {{first_name}}, your account is ready.</p>', custom: false },
      { kind: 'invite', subject: "You're invited to {{workspace}}", body_html: '<p><a href="{{link}}">Set your password</a></p><p>The link works for {{expires_in}}.</p>', custom: false },
    ],
    user_profile: {
      first_name_required: true,
      last_name_required: false,
      attributes: [{ name: 'company', required: false, signup: true, max_length: 80 }],
    },
    app_access: 'every_app',
  } as WorkspaceLoginSettings,
  /** The workspace's apps (bases whose API is on); the first is the base on screen */
  apps: [
    { base_id: 'mock-base-sales', title: 'Sales' },
    { base_id: 'mock-base-support', title: 'Support' },
  ],
  base: { redirect_urls: [], allowed_origins: [], default_roles: [], anonymous_for_signed_in: true } as BaseLoginSettings,
  loginSaved: false,
  roles: [
    { name: 'anonymous', description: 'Anyone with the public key, not signed in', builtin: true },
    { name: 'authenticated', description: 'Every signed-in user', builtin: true },
    { name: 'editor', description: 'Staff who edit orders', builtin: false },
  ] as { name: string; description?: string; builtin: boolean }[],
  tables: [
    { id: 't-orders', title: 'Orders', supported: true },
    { id: 't-customers', title: 'Customers', supported: true },
    { id: 't-products', title: 'Products', supported: true },
    { id: 't-suppliers', title: 'Suppliers', supported: true },
    { id: 't-notes', title: 'Notes 2024 (old)', supported: false },
  ],
  cells: {
    anonymous: { 't-products': { read: 'all', write: 'none' } },
    authenticated: { 't-orders': { read: 'own', write: 'own' }, 't-products': { read: 'all', write: 'none' } },
    editor: { 't-orders': { read: 'all', write: 'all' } },
  } as Record<string, Record<string, RuleCell>>,
  folderCells: {} as Record<string, Record<string, RuleCell>>,
  users: [] as (AppUser & { base_roles: string[]; sessions: number; last_email?: AppUserEmail; apps: string[] })[],
  storage: {
    enabled: false,
    allow_upload: true,
    allow_download: true,
    allow_delete: false,
    max_file_mb: 10,
    allowed_types: ['image/*', 'application/pdf'],
    folders: [] as StorageSettings['folders'],
  },
};

const seedUsers = () => {
  const people: [string, string, string, AppUser['status'], string[]][] = [
    ['maya.rao@example.com', 'Maya', 'Rao', 'active', ['editor']],
    ['li.chen@example.com', 'Li', 'Chen', 'active', []],
    ['sam.okafor@example.com', 'Sam', 'Okafor', 'unverified', []],
    ['priya.n@example.com', 'Priya', 'N', 'pending', []],
    ['omar.h@example.com', 'Omar', 'H', 'pending', []],
    ['tom.berg@example.com', 'Tom', 'Berg', 'blocked', []],
  ];
  state.users = people.map(([email, first, last, status, roles], i) => ({
    id: `u-${i + 1}`,
    email,
    first_name: first,
    last_name: last,
    status,
    ...(email.startsWith('priya') && { pending_reason: 'invite' as const, last_email: { kind: 'invite' as const, status: 'failed' as const, at: now() } }),
    ...(email.startsWith('omar') && { pending_reason: 'signup' as const }),
    email_verified: status === 'active' || status === 'blocked',
    attributes: (i === 0 ? { company: ['Acme'] } : {}) as Record<string, string[]>,
    created_at: new Date(Date.now() - (i + 1) * 86_400_000 * 3).toISOString(),
    base_roles: roles,
    sessions: status === 'active' ? 2 - (i % 2) : 0,
    // Some users may use the Sales app only, so stricter App access values have someone to lock out
    apps: i < 2 ? ['mock-base-sales'] : [],
  }));
};
seedUsers();

// ---- Overview ----

const pendingTables = () => (state.on && !state.synced ? [{ id: 't-suppliers', title: 'Suppliers' }] : []);
const ruledTables = () => state.tables.filter((t) => Object.values(state.cells).some((c) => c[t.id] && (c[t.id].read !== 'none' || c[t.id].write !== 'none'))).length;
const activeKeys = (kind: 'public' | 'secret') => state.keys.filter((k) => k.kind === kind && k.status === 'active');

const status = (baseId: string): AppAuthStatus => {
  const on = state.on;
  const pending = pendingTables();
  const pk = activeKeys('public').length;
  const sk = activeKeys('secret').length;
  const ruled = on ? ruledTables() : 0;
  return {
    base_id: baseId,
    base_title: 'Sales',
    workspace_id: 'ws-demo',
    workspace_title: 'Acme Workspace',
    state: on ? 'on' : 'off',
    configured: true,
    api: { base_id: baseId, enabled: on, public_id: 'bs_3eijvir3og', base_path: '/api/v1/bs_3eijvir3og', enabled_at: on ? now() : undefined },
    app_login: { realm_id: 'ws_8k2m9qx7ab', status: on ? 'on' : 'off', other_bases_on: 1 },
    grants: { state: pending.length ? 'pending' : 'in_step', tables: state.tables.length, pending_tables: pending },
    checklist: [
      { key: 'api_on', done: on, detail: 'Built-in roles Anonymous and Authenticated are ready.' },
      {
        key: 'keys_made',
        done: pk > 0 && sk > 0,
        detail: `${pk} public key${pk === 1 ? '' : 's'}, ${sk} secret key${sk === 1 ? '' : 's'}. Your server needs a secret key.`,
      },
      { key: 'rules_set', done: ruled > 0, detail: ruled ? `${ruled} of ${state.tables.length} tables have rules.` : 'Tables without rules stay locked.' },
      {
        key: 'grants_in_step',
        done: on && !pending.length,
        pending: on && pending.length > 0,
        detail: pending.length ? 'Suppliers is waiting to sync. App users get 403 on it until then.' : "Every table's access rules are in the login service.",
      },
      { key: 'login_settings_saved', done: state.loginSaved, detail: 'Sign-up, emails and the redirect addresses for this base.' },
    ],
    warnings: pending.map((t) => ({ kind: 'grants_pending', table_id: t.id, message: `Grants pending for ${t.title}: app users get 403 on this table until it syncs.` })),
    public_key: activeKeys('public')[0]?.value,
  };
};

const makeKey = (req: CreateApiKeyRequest, by = 'you'): CreatedApiKey => {
  const secret = `${req.kind === 'public' ? 'pk' : 'sk'}_live_${hex(32)}`;
  const key: ApiKey = {
    id: `k-${hex(6)}`,
    name: req.name,
    kind: req.kind,
    prefix: secret.slice(0, 12),
    value: req.kind === 'public' ? secret : undefined,
    schema_write: req.kind === 'secret' && req.schema_write,
    users_manage: req.kind === 'secret' && req.users_manage,
    status: 'active',
    created_at: now(),
    created_by: by,
    created_by_name: by,
    usage_count: 0,
    expires_at: req.expires_in_days ? new Date(Date.now() + req.expires_in_days * 86_400_000).toISOString() : undefined,
  };
  state.keys.unshift(key);
  return { key, secret };
};

// ---- Rules ----

const roleList = (): AppRole[] =>
  state.roles.map((r) => ({
    ...r,
    default: state.base.default_roles.includes(r.name),
    rules: Object.values(state.cells[r.name] ?? {}).filter((c) => c.read !== 'none' || c.write !== 'none').length,
  }));

const rules = (): AppRules => ({
  roles: roleList(),
  tables: state.tables.map((t) => ({ ...t, pending: pendingTables().some((p) => p.id === t.id) })),
  folders: state.storage.folders.map((f) => ({ id: f.name, title: f.name, supported: true, pending: false })),
  cells: clone(state.cells),
  folder: clone(state.folderCells),
  settings: clone(state.base),
});

const ensureRole = (name: string) => {
  if (!state.roles.some((r) => r.name === name)) throw new MockError(`No role named ${name}`, 'role_not_found', 404);
};

const validRoleName = (name: string) => {
  const n = name.trim();
  if (!n || n.length > 40 || n.includes(':') || ['anonymous', 'authenticated'].includes(n.toLowerCase()) || n.startsWith('default-roles-'))
    throw new MockError('This role name cannot be used', 'invalid_role_name', 400);
  if (state.roles.some((r) => r.name.toLowerCase() === n.toLowerCase())) throw new MockError(`A role named ${n} exists`, 'role_exists', 409);
  return n;
};

// ---- Users ----

const toUser = ({ base_roles, sessions: _s, last_email: _e, apps, ...u }: (typeof state.users)[number]): AppUser => ({
  ...u,
  roles: [...base_roles],
  has_access: apps.includes(state.apps[0].base_id),
});
const findUser = (id: string) => {
  const u = state.users.find((x) => x.id === id);
  if (!u) throw new MockError('No such app user', 'user_not_found', 404);
  return u;
};
/** The server sends in the background: the next read says sent */
const queueEmail = (u: (typeof state.users)[number], kind: AppUserEmail['kind']) => {
  u.last_email = { kind, status: 'queued', at: now() };
  setTimeout(() => {
    if (u.last_email?.status === 'queued') u.last_email = { kind, status: 'sent', at: now() };
  }, 2000);
};
const detail = (id: string): AppUserDetail => {
  const u = findUser(id);
  return {
    ...toUser(u),
    last_email: u.last_email,
    apps: state.apps.map((a) => ({ ...a, access: u.apps.includes(a.base_id) })),
    app_access: state.workspace.app_access,
    sessions: Array.from({ length: u.sessions }, (_, i) => ({
      id: `s-${id}-${i}`,
      ip_address: `203.0.113.${10 + i}`,
      started_at: new Date(Date.now() - (i + 1) * 3_600_000 * 7).toISOString(),
      last_access_at: new Date(Date.now() - (i + 1) * 600_000).toISOString(),
      this_base: i === 0,
    })),
  };
};

// ---- Access test ----

const rolesOf = (userId: string) => {
  if (!userId || userId === 'anonymous') return ['anonymous'];
  const u = findUser(userId);
  return ['authenticated', ...u.base_roles];
};

const testAccess = (req: AccessTestRequest): AccessTestResult => {
  const table = state.tables.find((t) => t.id === req.table_id);
  if (!table) throw new MockError('No such table', 'table_not_found', 404);
  const anonymous = !req.user_id || req.user_id === 'anonymous';
  const user = anonymous ? undefined : findUser(req.user_id);
  const subject = anonymous ? 'Anonymous' : user!.email;
  const base = { subject, table: table.title, action: req.action, via_anonymous: false, would_allow: [] as AccessTestResult['would_allow'] };
  if (user && user.status === 'blocked') return { ...base, allowed: false, reason: 'This user is blocked. Blocked users cannot sign in.' };
  if (pendingTables().some((p) => p.id === table.id))
    return { ...base, allowed: false, reason: `The rules of ${table.title} are not in the login service yet. Sync them on Overview.` };

  const tryRoles = (roles: string[]) => {
    for (const scope of ['all', 'own'] as const) {
      const role = roles.find((r) => state.cells[r]?.[table.id]?.[req.action] === scope);
      if (role) return { role, table: table.title, action: req.action, scope };
    }
    return undefined;
  };
  let decided = tryRoles(rolesOf(req.user_id));
  let viaAnonymous = false;
  if (!decided && !anonymous && state.base.anonymous_for_signed_in) {
    decided = tryRoles(['anonymous']);
    viaAnonymous = !!decided;
  }
  if (decided) {
    const sample =
      decided.scope === 'all'
        ? [1, 2, 3].map((i) => ({ id: i, title: `${table.title} #${i}`, created_time: now() }))
        : undefined;
    return {
      ...base,
      allowed: true,
      decided_by: decided,
      via_anonymous: viaAnonymous,
      sample,
      sample_note: decided.scope === 'own' ? `${table.title} has no owner column yet, so own rows can't be shown.` : undefined,
    };
  }
  const would = state.roles
    .filter((r) => r.name !== 'anonymous' && (anonymous ? true : r.name !== 'authenticated'))
    .slice(0, 3)
    .map((r) => ({ role: r.name, table: table.title, action: req.action, scope: 'all' as const }));
  return { ...base, allowed: false, would_allow: would, reason: `No role of ${subject} may ${req.action} ${table.title}.` };
};

// ---- Logs ----

const LOGS: ApiLogEntry[] = (() => {
  const tables = ['Orders', 'Products', 'Customers'];
  const out: ApiLogEntry[] = [];
  for (let i = 0; i < 240; i++) {
    const t = tables[i % 3];
    const failed = i % 11 === 0 ? 403 : i % 37 === 0 ? 500 : 0;
    const method = i % 5 === 0 ? 'POST' : i % 9 === 0 ? 'PATCH' : 'GET';
    const st = failed || (method === 'POST' ? 201 : 200);
    out.push({
      timestamp: new Date(Date.now() - i * 2_700_000).toISOString(),
      level: st >= 500 ? 'error' : st >= 400 ? 'warn' : 'info',
      message: `${method} /api/v1/bs_3eijvir3og/tables/${t}/records ${st}`,
      service: 'sereni-base',
      fields: {
        method,
        status: st,
        path: `/api/v1/bs_3eijvir3og/tables/${t}/records`,
        api: '/api/v1/:base/tables/:table/records',
        table: t,
        duration_ms: 12 + ((i * 7) % 180),
        request_id: `req_${hex(10)}`,
        error_code: st === 403 ? 'insufficient_grant' : st === 500 ? 'internal_error' : undefined,
        error_message: st === 403 ? `No role of this user may read ${t}.` : st === 500 ? 'Something went wrong.' : undefined,
        suggestion: st === 403 ? `Give a role read access to ${t} on Roles & rules.` : undefined,
        record_count: method === 'GET' && st === 200 ? 50 : undefined,
      },
    });
  }
  return out;
})();

const filterLogs = (f: ApiLogFilter) =>
  LOGS.filter(
    (e) =>
      (!f.level || e.level === f.level) &&
      (!f.status || String(e.fields.status) === String(f.status)) &&
      (!f.method || e.fields.method === f.method) &&
      (!f.table || e.fields.table === f.table) &&
      (!f.search || e.message.toLowerCase().includes(f.search.toLowerCase())) &&
      (!f.start || e.timestamp >= f.start) &&
      (!f.end || e.timestamp < f.end),
  );

// ---- Answers ----

export const developerMock = {
  get: async (baseId: string) => {
    await delay(200);
    return status(baseId);
  },
  enable: async (baseId: string) => {
    await delay(1500);
    state.on = true;
    if (!activeKeys('public').length) makeKey({ name: 'Web app', kind: 'public', expires_in_days: 0, schema_write: false, users_manage: false }, 'SereniBase');
    return status(baseId);
  },
  disable: async (baseId: string) => {
    await delay(400);
    state.on = false;
    return status(baseId);
  },
  sync: async (baseId: string) => {
    await delay(800);
    state.synced = true;
    return status(baseId);
  },

  listKeys: async () => {
    await delay();
    return clone(state.keys);
  },
  createKey: async (req: CreateApiKeyRequest) => {
    await delay(400);
    if (!req.name.trim()) throw new MockError('Give the key a name', 'invalid_key', 400);
    return clone(makeKey(req));
  },
  revokeKey: async (id: string) => {
    await delay();
    const k = state.keys.find((x) => x.id === id);
    if (!k) throw new MockError('No such key', 'key_not_found', 404);
    k.status = 'revoked';
    k.revoked_at = now();
    return clone(k);
  },

  getLogin: async () => {
    await delay();
    return { workspace: clone(state.workspace), base: clone(state.base) };
  },
  updateWorkspaceLogin: async (req: UpdateWorkspaceLoginSettings) => {
    await delay(500);
    const { templates, give_current_users_access: giveAll, ...rest } = req;
    if (rest.app_access === 'with_role')
      throw new MockError('"Only apps where the user has a role" is not available yet.', 'app_access_unavailable', 400);
    if (giveAll) for (const u of state.users) u.apps = state.apps.map((a) => a.base_id);
    Object.assign(state.workspace, rest);
    for (const t of templates ?? []) {
      const cur = state.workspace.templates.find((x) => x.kind === t.kind);
      if (cur && !t.reset) Object.assign(cur, { subject: t.subject, body_html: t.body_html, custom: true });
      if (cur && t.reset) cur.custom = false;
    }
    state.loginSaved = true;
    return clone(state.workspace);
  },
  updateBaseLogin: async (req: UpdateBaseLoginSettings) => {
    await delay(300);
    Object.assign(state.base, req);
    state.loginSaved = true;
    return clone(state.base);
  },

  getRules: async () => {
    await delay();
    return rules();
  },
  updateRules: async (changes: RuleChange[]) => {
    await delay(600);
    for (const c of changes) {
      ensureRole(c.role);
      if (c.role === 'anonymous' && (c.read === 'own' || c.write === 'own'))
        throw new MockError('Anonymous has no own rows: choose All or None', 'own_for_anonymous', 400);
      const map = c.kind === 'folder' ? state.folderCells : state.cells;
      const cur = { ...NONE, ...(map[c.role]?.[c.target] ?? {}) };
      map[c.role] = { ...(map[c.role] ?? {}), [c.target]: { read: c.read || cur.read, write: c.write || cur.write } };
    }
    return rules();
  },
  createRole: async (name: string, description?: string) => {
    await delay();
    const n = validRoleName(name);
    state.roles.push({ name: n, description, builtin: false });
    return rules();
  },
  updateRole: async (role: string, req: { name?: string; description?: string }) => {
    await delay();
    ensureRole(role);
    const r = state.roles.find((x) => x.name === role)!;
    if (r.builtin && req.name && req.name !== role) throw new MockError('Built-in roles cannot be renamed', 'role_builtin', 400);
    if (req.name && req.name !== role) {
      const n = validRoleName(req.name);
      r.name = n;
      state.cells[n] = state.cells[role] ?? {};
      delete state.cells[role];
      state.base.default_roles = state.base.default_roles.map((d) => (d === role ? n : d));
      state.users.forEach((u) => (u.base_roles = u.base_roles.map((x) => (x === role ? n : x))));
    }
    if (req.description !== undefined) r.description = req.description;
    return rules();
  },
  deleteRole: async (role: string) => {
    await delay();
    ensureRole(role);
    if (state.roles.find((r) => r.name === role)!.builtin) throw new MockError('Built-in roles cannot be deleted', 'role_builtin', 400);
    state.roles = state.roles.filter((r) => r.name !== role);
    delete state.cells[role];
    delete state.folderCells[role];
    state.base.default_roles = state.base.default_roles.filter((d) => d !== role);
    state.users.forEach((u) => (u.base_roles = u.base_roles.filter((x) => x !== role)));
    return rules();
  },

  listUsers: async (q: AppUserQuery): Promise<AppUserPage> => {
    await delay();
    const page = q.page || 1;
    const size = q.page_size || 20;
    const s = (q.search ?? '').toLowerCase();
    const all = state.users.filter(
      (u) => (!q.status || u.status === q.status) && (!s || `${u.email} ${u.first_name} ${u.last_name}`.toLowerCase().includes(s)),
    );
    const items = all.slice((page - 1) * size, page * size).map(toUser);
    return { items, page, page_size: size, has_more: all.length > page * size };
  },
  getUser: async (id: string) => {
    await delay();
    return detail(id);
  },
  createUser: async (req: CreateAppUserRequest) => {
    await delay(500);
    const email = req.email.trim().toLowerCase();
    if (state.users.some((u) => u.email === email)) throw new MockError('An app user with this email exists', 'user_exists', 409);
    if (req.invite && !state.base.redirect_urls.length)
      throw new MockError('Add a redirect address on Login settings first: the invite link opens it', 'no_redirect_address', 409);
    const u: (typeof state.users)[number] = {
      id: `u-${hex(6)}`,
      email,
      first_name: req.first_name,
      last_name: req.last_name,
      status: req.invite ? 'pending' : 'active',
      pending_reason: req.invite ? 'invite' : undefined,
      email_verified: !req.invite,
      attributes: req.attributes ?? {},
      created_at: now(),
      base_roles: [...req.roles],
      sessions: 0,
      apps: [state.apps[0].base_id],
    };
    state.users.unshift(u);
    queueEmail(u, req.invite ? 'invite' : 'welcome');
    return detail(u.id);
  },
  updateUser: async (id: string, req: UpdateAppUserRequest) => {
    await delay();
    const u = findUser(id);
    Object.assign(u, Object.fromEntries(Object.entries(req).filter(([, v]) => v !== undefined)));
    return toUser(u);
  },
  deleteUser: async (id: string) => {
    await delay();
    findUser(id);
    state.users = state.users.filter((u) => u.id !== id);
  },
  userAction: async (id: string, action: AppUserAction) => {
    await delay(400);
    const u = findUser(id);
    if (action === 'block') {
      u.status = 'blocked';
      u.sessions = 0;
    }
    if (action === 'unblock') u.status = u.email_verified ? 'active' : 'unverified';
    if (action === 'activate') {
      u.status = 'active';
      u.pending_reason = undefined;
      u.email_verified = true;
    }
    if (action === 'sign-out') u.sessions = 0;
    if (action === 'resend-invite') queueEmail(u, 'invite');
    if (action === 'resend-verification') queueEmail(u, 'verify_email');
    if (action === 'password-reset') queueEmail(u, 'reset_password');
    return detail(id);
  },
  appAccessImpact: async (value: AppAccess): Promise<AppAccessImpact> => {
    await delay(400);
    const apps = state.apps.map((a) => ({
      ...a,
      lose: value === 'every_app' ? 0 : state.users.filter((u) => !u.apps.includes(a.base_id)).length,
    }));
    const lost = (u: (typeof state.users)[number]) => state.apps.filter((a) => !u.apps.includes(a.base_id)).length;
    return {
      value,
      apps,
      users: state.users.length,
      partial: false,
      lose_all: value === 'every_app' ? 0 : state.users.filter((u) => lost(u) === state.apps.length).length,
      lose_some: value === 'every_app' ? 0 : state.users.filter((u) => lost(u) > 0).length,
    };
  },
  setUserApps: async (id: string, baseIds: string[]) => {
    await delay(300);
    findUser(id).apps = [...baseIds];
    return detail(id);
  },
  setUserRoles: async (id: string, roles: string[]) => {
    await delay(300);
    roles.forEach(ensureRole);
    findUser(id).base_roles = [...roles];
    return detail(id);
  },

  testAccess: async (req: AccessTestRequest) => {
    await delay(500);
    return testAccess(req);
  },

  listLogs: async (f: ApiLogFilter): Promise<ApiLogPage> => {
    await delay(300);
    const all = filterLogs(f);
    const from = Number(f.cursor || 0);
    const limit = f.limit || 50;
    const entries = all.slice(from, from + limit);
    return { query: '(mock)', count: entries.length, entries, next_cursor: all.length > from + limit ? String(from + limit) : undefined };
  },
  countLogs: async (f: ApiLogFilter) => {
    await delay(80);
    return filterLogs(f).length;
  },

  getStorage: async () => {
    await delay();
    return clone(state.storage);
  },
  updateStorage: async (req: UpdateStorageRequest) => {
    await delay(300);
    Object.assign(state.storage, req);
    return clone(state.storage);
  },
  createFolder: async (name: string) => {
    await delay(400);
    const n = name.trim();
    if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(n))
      throw new MockError('Use lower-case letters, digits, - and _ (up to 40), starting with a letter or digit', 'invalid_folder', 400);
    if (state.storage.folders.some((f) => f.name === n)) throw new MockError(`A folder named ${n} exists`, 'folder_exists', 409);
    state.storage.folders.push({ name: n, created_at: now(), file_count: n === 'full' ? 3 : 0, pending: false });
    return clone(state.storage);
  },
  // A folder named "full" has files
  deleteFolder: async (name: string, force = false) => {
    await delay(300);
    const files = state.storage.folders.find((f) => f.name === name)?.file_count ?? 0;
    if (files > 0 && !force) throw new MockError(`This folder has ${files} files.`, 'folder_not_empty', 409);
    state.storage.folders = state.storage.folders.filter((f) => f.name !== name);
    Object.values(state.folderCells).forEach((m) => delete m[name]);
    return clone(state.storage);
  },
};
