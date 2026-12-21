// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Developer section: calls to sereni-base's /base/{id}/app-auth routes. The SDK has no methods for them yet
// and keeps its HTTP client private, so this is a small axios client with the same base URL, token and
// workspace/base headers as the SDK client.
//
// VITE_DEVELOPER_MOCK=true answers from memory instead, so the screens can be tried without sereni-auth.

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
  AppUserDetail,
  AppUserPage,
  AppUserQuery,
  CreateApiKeyRequest,
  CreateAppUserRequest,
  CreatedApiKey,
  LoginSettings,
  RuleChange,
  StorageSettings,
  UpdateAppUserRequest,
  UpdateBaseLoginSettings,
  UpdateStorageRequest,
  UpdateWorkspaceLoginSettings,
} from '../types/developer';
import { developerMock as mock } from './developerMock';

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || '';
const MOCK = String((import.meta as any).env?.VITE_DEVELOPER_MOCK ?? '') === 'true';

const http = axios.create({ baseURL: `${API_BASE_URL}/api/v1`, timeout: 60_000 });

http.interceptors.request.use(async (config) => {
  const token = await getStoredToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  const { selectedWorkspaceId, selectedBaseId } = useNavigationStore.getState();
  config.headers.set('workspace', selectedWorkspaceId ?? '');
  config.headers.set('base', selectedBaseId ?? '');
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
  getAppAuth: (baseId: string): Promise<AppAuthStatus> => (MOCK ? mock.get(baseId) : call('get', `${b(baseId)}/app-auth`)),
  /** POST /base/{id}/app-auth: turn the API on with app login. Safe to repeat ("Try again") */
  enableAppAuth: (baseId: string): Promise<AppAuthStatus> => (MOCK ? mock.enable(baseId) : call('post', `${b(baseId)}/app-auth`)),
  /** DELETE /base/{id}/app-auth: turn the API off; keys, roles and rules are kept */
  disableAppAuth: (baseId: string): Promise<AppAuthStatus> =>
    MOCK ? mock.disable(baseId) : call('delete', `${b(baseId)}/app-auth`),
  /** POST /base/{id}/app-auth/sync: send every table's access rules to the login service again */
  syncAppAuth: (baseId: string): Promise<AppAuthStatus> => (MOCK ? mock.sync(baseId) : call('post', `${b(baseId)}/app-auth/sync`)),

  // ---- Screen 2: API keys ----
  listKeys: (baseId: string): Promise<ApiKey[]> => (MOCK ? mock.listKeys() : call('get', `${b(baseId)}/api-keys`)),
  /** The answer carries the full key once */
  createKey: (baseId: string, req: CreateApiKeyRequest): Promise<CreatedApiKey> =>
    MOCK ? mock.createKey(req) : call('post', `${b(baseId)}/api-keys`, req),
  revokeKey: (baseId: string, keyId: string): Promise<ApiKey> =>
    MOCK ? mock.revokeKey(keyId) : call('post', `${b(baseId)}/api-keys/${encodeURIComponent(keyId)}/revoke`),

  // ---- Screen 3 and 3b: Login settings ----
  /** Workspace settings (shared by every base) and this base's own */
  getLoginSettings: (baseId: string): Promise<LoginSettings> =>
    MOCK ? mock.getLogin() : call('get', `${b(baseId)}/app-auth/settings`),
  /** PATCH /workspace/{ws}/app-auth/settings: applies to every base of the workspace */
  updateWorkspaceLoginSettings: (workspaceId: string, req: UpdateWorkspaceLoginSettings): Promise<LoginSettings['workspace']> =>
    MOCK ? mock.updateWorkspaceLogin(req) : call('patch', `${w(workspaceId)}/app-auth/settings`, req),
  /** GET /workspace/{ws}/app-auth/app-access/impact: who a stricter App access would lock out */
  appAccessImpact: (workspaceId: string, value: AppAccess): Promise<AppAccessImpact> =>
    MOCK ? mock.appAccessImpact(value) : call('get', `${w(workspaceId)}/app-auth/app-access/impact`, undefined, { value }),
  /** PATCH /base/{id}/app-auth/settings: this base only */
  updateBaseLoginSettings: (baseId: string, req: UpdateBaseLoginSettings): Promise<LoginSettings['base']> =>
    MOCK ? mock.updateBaseLogin(req) : call('patch', `${b(baseId)}/app-auth/settings`, req),

  // ---- Screen 4 and 4b: Roles & rules ----
  getRules: (baseId: string): Promise<AppRules> => (MOCK ? mock.getRules() : call('get', `${b(baseId)}/app-rules`)),
  /** Applies the changed cells at once and answers with the new grid */
  updateRules: (baseId: string, changes: RuleChange[]): Promise<AppRules> =>
    MOCK ? mock.updateRules(changes) : call('put', `${b(baseId)}/app-rules`, { changes }),
  createRole: (baseId: string, name: string, description?: string): Promise<AppRules> =>
    MOCK ? mock.createRole(name, description) : call('post', `${b(baseId)}/app-roles`, { name, description }),
  updateRole: (baseId: string, role: string, req: { name?: string; description?: string }): Promise<AppRules> =>
    MOCK ? mock.updateRole(role, req) : call('patch', `${b(baseId)}/app-roles/${encodeURIComponent(role)}`, req),
  deleteRole: (baseId: string, role: string): Promise<AppRules> =>
    MOCK ? mock.deleteRole(role) : call('delete', `${b(baseId)}/app-roles/${encodeURIComponent(role)}`),

  // ---- Screen 5: App users (workspace-wide; roles are per base) ----
  listUsers: (workspaceId: string, baseId: string, q: AppUserQuery): Promise<AppUserPage> =>
    MOCK ? mock.listUsers(q) : call('get', `${w(workspaceId)}/app-users`, undefined, { ...q, base_id: baseId }),
  getUser: (workspaceId: string, baseId: string, userId: string): Promise<AppUserDetail> =>
    MOCK ? mock.getUser(userId) : call('get', `${w(workspaceId)}/app-users/${u(userId)}`, undefined, { base_id: baseId }),
  createUser: (workspaceId: string, req: CreateAppUserRequest): Promise<AppUserDetail> =>
    MOCK ? mock.createUser(req) : call('post', `${w(workspaceId)}/app-users`, req),
  updateUser: (workspaceId: string, baseId: string, userId: string, req: UpdateAppUserRequest): Promise<AppUser> =>
    MOCK ? mock.updateUser(userId, req) : call('patch', `${w(workspaceId)}/app-users/${u(userId)}`, req, { base_id: baseId }),
  deleteUser: (workspaceId: string, userId: string): Promise<void> =>
    MOCK ? mock.deleteUser(userId) : call('delete', `${w(workspaceId)}/app-users/${u(userId)}`),
  userAction: (workspaceId: string, baseId: string, userId: string, action: AppUserAction): Promise<AppUserDetail> =>
    MOCK
      ? mock.userAction(userId, action)
      : call('post', `${w(workspaceId)}/app-users/${u(userId)}/${action}`, undefined, { base_id: baseId }),
  /** PUT /workspace/{ws}/app-users/{uid}/apps: the full list of bases whose app the user may use */
  setUserApps: (workspaceId: string, userId: string, baseIds: string[]): Promise<AppUserDetail> =>
    MOCK ? mock.setUserApps(userId, baseIds) : call('put', `${w(workspaceId)}/app-users/${u(userId)}/apps`, { base_ids: baseIds }),
  /** PUT /base/{id}/app-users/{uid}/roles: the user's full list of roles on this base */
  setUserRoles: (baseId: string, userId: string, roles: string[]): Promise<AppUserDetail> =>
    MOCK ? mock.setUserRoles(userId, roles) : call('put', `${b(baseId)}/app-users/${u(userId)}/roles`, { roles }),

  // ---- Screen 6: Test as user ----
  testAccess: (baseId: string, req: AccessTestRequest): Promise<AccessTestResult> =>
    MOCK ? mock.testAccess(req) : call('post', `${b(baseId)}/app-rules/test`, req),

  // ---- Screen 7: Logs & usage (the base API log routes) ----
  listLogs: (baseId: string, f: ApiLogFilter): Promise<ApiLogPage> =>
    MOCK ? mock.listLogs(f) : call('get', `${b(baseId)}/api/logs`, undefined, { ...f }),
  countLogs: (baseId: string, f: ApiLogFilter): Promise<number> =>
    MOCK
      ? mock.countLogs(f)
      : call<{ count: number }>('get', `${b(baseId)}/api/logs/count`, undefined, { ...f, limit: undefined, cursor: undefined }).then(
          (r) => r?.count ?? 0,
        ),

  // ---- Screen 8: Storage API ----
  getStorage: (baseId: string): Promise<StorageSettings> => (MOCK ? mock.getStorage() : call('get', `${b(baseId)}/app-storage`)),
  updateStorage: (baseId: string, req: UpdateStorageRequest): Promise<StorageSettings> =>
    MOCK ? mock.updateStorage(req) : call('patch', `${b(baseId)}/app-storage`, req),
  createFolder: (baseId: string, name: string): Promise<StorageSettings> =>
    MOCK ? mock.createFolder(name) : call('post', `${b(baseId)}/app-storage/folders`, { name }),
  /** A folder with files is refused (409 folder_not_empty) unless force is set, which deletes the files too */
  deleteFolder: (baseId: string, name: string, force = false): Promise<StorageSettings> =>
    MOCK
      ? mock.deleteFolder(name, force)
      : call('delete', `${b(baseId)}/app-storage/folders/${encodeURIComponent(name)}`, undefined, force ? { force: true } : undefined),
};
