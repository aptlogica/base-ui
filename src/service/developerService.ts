// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Developer section: calls to sereni-base's /base/{id}/app-auth routes. The SDK has no methods for them yet
// and keeps its HTTP client private, so this is a small axios client with the same base URL, token and
// workspace/base headers as the SDK client.

import axios, { AxiosError } from 'axios';
import { getStoredToken } from './clientService';
import { useNavigationStore } from '../stores/navigationStore';
import type {
  AccessTestRequest,
  AccessTestResult,
  ApiKey,
  ApiLogFilter,
  ApiLogPage,
  AppAccess,
  AppAccessImpact,
  AppAuthStatus,
  AppRules,
  AppUser,
  AppUserAction,
  AppUserBaseSummary,
  AppUserDetail,
  AppUserPage,
  AppUserQuery,
  CreateApiKeyRequest,
  CreateAppUserRequest,
  CreateAppUsersRequest,
  CreateAppUsersResult,
  EmailLinkApp,
  CreatedApiKey,
  LoginSettings,
  PeoplePage,
  Person,
  RuleChange,
  StorageSettings,
  UpdateAppUserRequest,
  UpdateBaseLoginSettings,
  UpdateStorageRequest,
  UpdateWorkspaceLoginSettings,
  WorkspaceAppAuth,
  WorkspaceAppState,
  WorkspaceLoginSettings,
  WorkspaceRoles,
  WorkspaceUserRolesRequest,
} from '../types/developer';

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || '';

const http = axios.create({ baseURL: `${API_BASE_URL}/api/v1`, timeout: 60_000 });

http.interceptors.request.use(async (config) => {
  const token = await getStoredToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  const { selectedWorkspaceId, selectedBaseId } = useNavigationStore.getState();
  config.headers.set('workspace', selectedWorkspaceId ?? '');
  // A /base/{id} route is checked against the base header: the workspace Developer calls several bases, so the
  // base named in the address wins over the selected one
  const inUrl = /^\/base\/([^/?]+)/.exec(config.url ?? '')?.[1];
  config.headers.set('base', inUrl ? decodeURIComponent(inUrl) : (selectedBaseId ?? ''));
  return config;
});

/** An error answer of sereni-base, with its code (e.g. APA_1002) and the message to show */
export class DeveloperApiError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'DeveloperApiError';
  }
}

interface Envelope<T> {
  success?: boolean;
  data?: T;
  error?: { code?: string; message?: string; details?: string };
}

/** Leaves out empty query values, so filters that are not set are not sent */
const clean = (params: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));

const toError = (err: unknown): DeveloperApiError => {
  if (err instanceof DeveloperApiError) return err;
  const ax = err as AxiosError<Envelope<unknown>>;
  const body = ax?.response?.data;
  const message = body?.error?.message || ax?.message || 'Something went wrong';
  return new DeveloperApiError(message, body?.error?.code, ax?.response?.status);
};

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

async function call<T>(method: Method, url: string, data?: unknown, params?: Record<string, unknown>): Promise<T> {
  try {
    const res = await http.request<Envelope<T>>({ method, url, data, params: params && clean(params) });
    return res.data.data as T;
  } catch (err) {
    throw toError(err);
  }
}

const b = (baseId: string) => `/base/${encodeURIComponent(baseId)}`;
const w = (workspaceId: string) => `/workspace/${encodeURIComponent(workspaceId)}`;
const u = (userId: string) => encodeURIComponent(userId);

/** POST /user/resend-invite: a new invite for a pending workspace member. Here because the SDK has no method for it. */
export const resendMemberInviteService = (userId: string): Promise<void> => call('post', '/user/resend-invite', { user_id: userId });

export const developerService = {
  // ---- Screen 1: Overview ----
  /** GET /base/{id}/app-auth: the Overview switch, checklist and warnings */
  getAppAuth: (baseId: string): Promise<AppAuthStatus> => call('get', `${b(baseId)}/app-auth`),
  /** POST /base/{id}/app-auth: turn the API on with app login. Safe to repeat ("Try again") */
  enableAppAuth: (baseId: string): Promise<AppAuthStatus> => call('post', `${b(baseId)}/app-auth`),
  /** DELETE /base/{id}/app-auth: turn the API off; keys, roles and rules are kept */
  disableAppAuth: (baseId: string): Promise<AppAuthStatus> =>
    call('delete', `${b(baseId)}/app-auth`),
  /** POST /base/{id}/app-auth/sync: send every table's access rules to the login service again */
  syncAppAuth: (baseId: string): Promise<AppAuthStatus> => call('post', `${b(baseId)}/app-auth/sync`),

  // ---- Screen 2: API keys ----
  listKeys: (baseId: string): Promise<ApiKey[]> => call('get', `${b(baseId)}/api-keys`),
  /** The answer carries the full key once */
  createKey: (baseId: string, req: CreateApiKeyRequest): Promise<CreatedApiKey> =>
    call('post', `${b(baseId)}/api-keys`, req),
  revokeKey: (baseId: string, keyId: string): Promise<ApiKey> =>
    call('post', `${b(baseId)}/api-keys/${encodeURIComponent(keyId)}/revoke`),

  // ---- Screen 3 and 3b: Login settings ----
  /** Workspace settings (shared by every base) and this base's own */
  getLoginSettings: (baseId: string): Promise<LoginSettings> =>
    call('get', `${b(baseId)}/app-auth/settings`),
  /** PATCH /workspace/{ws}/app-auth/settings: applies to every base of the workspace */
  updateWorkspaceLoginSettings: (workspaceId: string, req: UpdateWorkspaceLoginSettings): Promise<LoginSettings['workspace']> =>
    call('patch', `${w(workspaceId)}/app-auth/settings`, req),
  /** GET /workspace/{ws}/app-auth/app-access/impact: who a stricter App access would lock out */
  appAccessImpact: (workspaceId: string, value: AppAccess): Promise<AppAccessImpact> =>
    call('get', `${w(workspaceId)}/app-auth/app-access/impact`, undefined, { value }),
  /** PATCH /base/{id}/app-auth/settings: this base only */
  updateBaseLoginSettings: (baseId: string, req: UpdateBaseLoginSettings): Promise<LoginSettings['base']> =>
    call('patch', `${b(baseId)}/app-auth/settings`, req),

  // ---- Screen 4 and 4b: Roles & rules ----
  getRules: (baseId: string): Promise<AppRules> => call('get', `${b(baseId)}/app-rules`),
  /** Applies the changed cells at once and answers with the new grid */
  updateRules: (baseId: string, changes: RuleChange[]): Promise<AppRules> =>
    call('put', `${b(baseId)}/app-rules`, { changes }),
  createRole: (baseId: string, name: string, description?: string): Promise<AppRules> =>
    call('post', `${b(baseId)}/app-roles`, { name, description }),
  updateRole: (baseId: string, role: string, req: { name?: string; description?: string; manage_users?: boolean; manage_base?: boolean }): Promise<AppRules> =>
    call('patch', `${b(baseId)}/app-roles/${encodeURIComponent(role)}`, req),
  deleteRole: (baseId: string, role: string): Promise<AppRules> =>
    call('delete', `${b(baseId)}/app-roles/${encodeURIComponent(role)}`),

  // ---- Screen 5: App users (workspace-wide; roles are per base) ----
  listUsers: (workspaceId: string, baseId: string, q: AppUserQuery): Promise<AppUserPage> =>
    call('get', `${w(workspaceId)}/app-users`, undefined, { ...q, base_id: baseId }),
  getUser: (workspaceId: string, baseId: string, userId: string): Promise<AppUserDetail> =>
    call('get', `${w(workspaceId)}/app-users/${u(userId)}`, undefined, { base_id: baseId }),
  createUser: (workspaceId: string, req: CreateAppUserRequest): Promise<AppUserDetail> =>
    call('post', `${w(workspaceId)}/app-users`, req),
  /** POST /workspace/{ws}/app-users/bulk: a result per email; one that fails doesn't stop the others */
  createUsers: (workspaceId: string, req: CreateAppUsersRequest): Promise<CreateAppUsersResult> =>
    call('post', `${w(workspaceId)}/app-users/bulk`, req),
  updateUser: (workspaceId: string, baseId: string, userId: string, req: UpdateAppUserRequest): Promise<AppUser> =>
    call('patch', `${w(workspaceId)}/app-users/${u(userId)}`, req, { base_id: baseId }),
  deleteUser: (workspaceId: string, userId: string): Promise<void> =>
    call('delete', `${w(workspaceId)}/app-users/${u(userId)}`),
  userAction: (workspaceId: string, baseId: string, userId: string, action: AppUserAction, linkBaseId?: string): Promise<AppUserDetail> =>
    call('post', `${w(workspaceId)}/app-users/${u(userId)}/${action}`, undefined, { base_id: baseId, link_base_id: linkBaseId }),
  /** GET /workspace/{ws}/app-auth/email-links: the apps an email's link can open, the user's own apps first */
  emailLinks: (workspaceId: string, baseId: string, userId: string): Promise<EmailLinkApp[]> =>
    call('get', `${w(workspaceId)}/app-auth/email-links`, undefined, { base_id: baseId, user_id: userId }),
  /** PUT /workspace/{ws}/app-users/{uid}/apps: the full list of bases whose app the user may use */
  setUserApps: (workspaceId: string, userId: string, baseIds: string[]): Promise<AppUserDetail> =>
    call('put', `${w(workspaceId)}/app-users/${u(userId)}/apps`, { base_ids: baseIds }),
  /** PUT /base/{id}/app-users/{uid}/roles: the user's full list of roles on this base */
  setUserRoles: (baseId: string, userId: string, roles: string[]): Promise<AppUserDetail> =>
    call('put', `${b(baseId)}/app-users/${u(userId)}/roles`, { roles }),

  // ---- Workspace Developer ----
  /** GET /workspace/{ws}/app-auth: the workspace's app login and each base's API and app login */
  getWorkspaceAppAuth: (workspaceId: string): Promise<WorkspaceAppAuth> => call('get', `${w(workspaceId)}/app-auth`),
  /** POST /workspace/{ws}/app-auth: turns app login on for the workspace (its realm, no applications) */
  enableWorkspaceAppAuth: (workspaceId: string): Promise<WorkspaceAppAuth> => call('post', `${w(workspaceId)}/app-auth`),
  /** DELETE /workspace/{ws}/app-auth: turns it off; every base API of the workspace then refuses requests */
  disableWorkspaceAppAuth: (workspaceId: string): Promise<WorkspaceAppAuth> => call('delete', `${w(workspaceId)}/app-auth`),
  /** GET /workspace/{ws}/app-auth/settings: the workspace's login settings, with the ones moved from each base */
  getWorkspaceLoginSettings: (workspaceId: string): Promise<WorkspaceLoginSettings> => call('get', `${w(workspaceId)}/app-auth/settings`),
  /** The workspace's one list of roles; each app holds a copy */
  listWorkspaceRoles: (workspaceId: string): Promise<WorkspaceRoles> => call('get', `${w(workspaceId)}/app-roles`),
  createWorkspaceRole: (workspaceId: string, name: string, description?: string): Promise<WorkspaceRoles> =>
    call('post', `${w(workspaceId)}/app-roles`, { name, description }),
  updateWorkspaceRole: (workspaceId: string, role: string, req: { name?: string; description?: string }): Promise<WorkspaceRoles> =>
    call('patch', `${w(workspaceId)}/app-roles/${encodeURIComponent(role)}`, req),
  deleteWorkspaceRole: (workspaceId: string, role: string): Promise<WorkspaceRoles> =>
    call('delete', `${w(workspaceId)}/app-roles/${encodeURIComponent(role)}`),
  /** POST /workspace/{ws}/app-roles/sync: adds each role to the apps that miss it */
  syncWorkspaceRoles: (workspaceId: string): Promise<WorkspaceRoles> => call('post', `${w(workspaceId)}/app-roles/sync`),
  /** PUT /workspace/{ws}/app-users/{uid}/roles: the user's full list of roles, in every app or in base_ids */
  setWorkspaceUserRoles: (workspaceId: string, userId: string, req: WorkspaceUserRolesRequest): Promise<AppUserDetail> =>
    call('put', `${w(workspaceId)}/app-users/${u(userId)}/roles`, req),
  /** GET /workspace/{ws}/app-users/{uid}/summary: what the user can do in each app */
  userSummary: (workspaceId: string, userId: string): Promise<AppUserBaseSummary[]> =>
    call('get', `${w(workspaceId)}/app-users/${u(userId)}/summary`),

  // ---- Screen 6: Test as user ----
  testAccess: (baseId: string, req: AccessTestRequest): Promise<AccessTestResult> =>
    call('post', `${b(baseId)}/app-rules/test`, req),

  // ---- Screen 7: Logs & usage (the base API log routes) ----
  listLogs: (baseId: string, f: ApiLogFilter): Promise<ApiLogPage> =>
    call('get', `${b(baseId)}/api/logs`, undefined, { ...f }),
  countLogs: (baseId: string, f: ApiLogFilter): Promise<number> =>
    call<{ count: number }>('get', `${b(baseId)}/api/logs/count`, undefined, { ...f, limit: undefined, cursor: undefined }).then(
          (r) => r?.count ?? 0,
        ),

  // ---- Screen 8: Storage API ----
  getStorage: (baseId: string): Promise<StorageSettings> => call('get', `${b(baseId)}/app-storage`),
  updateStorage: (baseId: string, req: UpdateStorageRequest): Promise<StorageSettings> =>
    call('patch', `${b(baseId)}/app-storage`, req),
  createFolder: (baseId: string, name: string): Promise<StorageSettings> =>
    call('post', `${b(baseId)}/app-storage/folders`, { name }),
  updateFolder: (baseId: string, name: string, isPublic: boolean): Promise<StorageSettings> =>
    call('patch', `${b(baseId)}/app-storage/folders/${encodeURIComponent(name)}`, { public: isPublic }),
  /** A folder with files is refused (409 folder_not_empty) unless force is set, which deletes the files too */
  deleteFolder: (baseId: string, name: string, force = false): Promise<StorageSettings> =>
    call('delete', `${b(baseId)}/app-storage/folders/${encodeURIComponent(name)}`, undefined, force ? { force: true } : undefined),

  /** Whether the workspace's app login is on; maintainers may read it too */
  getWorkspaceAppState: (workspaceId: string): Promise<WorkspaceAppState> => call('get', `${w(workspaceId)}/app-auth/state`),

  // ---- People in records ----
  /** Names of the people behind stored references; unknown ones are left out */
  lookupPeople: (baseId: string, refs: string[]): Promise<Person[]> => call('post', `${b(baseId)}/people/lookup`, { refs }),
  /** App users who can be picked for a record of this base */
  searchPeople: (baseId: string, search: string, page: number): Promise<PeoplePage> =>
    call('get', `${b(baseId)}/people`, undefined, { search, page }),
  /** The app user who owns the record. Owners and co-owners only, like the next one. */
  getRecordOwner: (baseId: string, tableId: string, rowKey: string): Promise<{ owner: Person | null }> =>
    call('get', `${b(baseId)}/records/owner`, undefined, { table_id: tableId, row_key: rowKey }),
  /** null takes the owner away. All the records are changed, or none. */
  setRecordOwner: (baseId: string, tableId: string, rowKeys: string[], userId: string | null): Promise<unknown> =>
    call('put', `${b(baseId)}/records/owner`, { table_id: tableId, row_keys: rowKeys, user_id: userId }),
};
