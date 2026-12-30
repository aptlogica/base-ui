// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { SereniBaseClient } from 'serenibase-sdk';
import type {
  CheckTableConstraint,
  ConstraintCheckResult,
  CreateAutomation,
  CreateTableConstraint,
  SplitTableRequest,
  MergeTablesRequest,
  StandardResponse,
  TableConstraint,
  TableConstraintType,
  UpdateTableConstraint,
  UpsertRow,
  UpsertRowResult,
  ValidateAutomation,
} from 'serenibase-sdk';
import { WorkspaceBaseInput } from "../types/interfaces/workspace.interface.js";
import { decodeJwt } from 'jose';
import { LoginParams, VerifyOtpParams, ResendOtpParams } from '../types/interfaces/auth.js';

interface TokenData {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  refresh_expires_at?: number;
}

const STORAGE_KEY = '_st_';
const REFRESH_KEY = '_rt_';

const OBFUSCATE_TOKENS: boolean = Boolean((import.meta as any).env?.VITE_TOKEN_OBFUSCATE);
const obfuscate = (data: string): string => {
  if (!OBFUSCATE_TOKENS) return data;
  return btoa(data).split('').reverse().join('');
};

const deobfuscate = (data: string): string => {
  try {
    if (!OBFUSCATE_TOKENS) return data;
    return atob(data.split('').reverse().join(''));
  } catch {
    return '';
  }
};

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || '';


const storeTokenSecurely = (tokenData: TokenData): void => {
  try {
    sessionStorage.setItem(STORAGE_KEY, obfuscate(tokenData.access_token));
    if (tokenData.refresh_token) {
      sessionStorage.setItem(REFRESH_KEY, obfuscate(tokenData.refresh_token));
    }
    if (tokenData.expires_at) {
      sessionStorage.setItem('_te_', tokenData.expires_at.toString());
    }
    if (tokenData.refresh_expires_at) {
      sessionStorage.setItem('_rte_', tokenData.refresh_expires_at.toString());
    }
  } catch (error) {
    console.error('Error storing tokens securely:', error);
  }
};

/**
 * Retrieves the stored access token from sessionStorage
 * @returns The access token string, or empty string if not found
 */
export const getStoredAccessToken = (): string => {
  try {
    const token = sessionStorage.getItem(STORAGE_KEY);
    return token ? deobfuscate(token) : '';
  } catch {
    return '';
  }
};

/**
 * Retrieves the stored refresh token from sessionStorage
 * @returns The refresh token string, or empty string if not found
 */
export const getStoredRefreshToken = (): string => {
  try {
    const token = sessionStorage.getItem(REFRESH_KEY);
    return token ? deobfuscate(token) : '';
  } catch {
    return '';
  }
};

/**
 * Retrieves the access token expiry timestamp from sessionStorage
 * @returns The expiry timestamp in seconds, or 0 if not found
 */
const getTokenExpiry = (): number => {
  try {
    const expiry = sessionStorage.getItem('_te_');
    return expiry ? Number(expiry) : 0;
  } catch {
    return 0;
  }
};

/**
 * Retrieves the refresh token expiry timestamp from sessionStorage
 * @returns The expiry timestamp in seconds, or 0 if not found
 */
const getRefreshTokenExpiry = (): number => {
  try {
    const expiry = sessionStorage.getItem('_rte_');
    return expiry ? Number(expiry) : 0;
  } catch {
    return 0;
  }
};

/**
 * Checks if a token is expired based on its expiry timestamp
 * Uses a 1-minute buffer to refresh tokens before actual expiry
 * @param expiryTime - Token expiry timestamp in seconds
 * @returns True if token is expired or will expire within 1 minute
 */
const isTokenExpired = (expiryTime: number): boolean => {
  if (!expiryTime) return true;
  const currentTime = Math.floor(Date.now() / 1000);
  const timeLeft = expiryTime - currentTime;
  // Dynamic buffer: 10% of remaining time, capped at 30s, min 5s.
  // Prevents immediate expiry when access tokens are short-lived (e.g., 60s).
  const bufferTime = Math.min(30, Math.max(5, Math.floor(timeLeft * 0.1)));
  return currentTime >= (expiryTime - bufferTime);
};

/**
 * Clears all stored tokens and expiry timestamps from sessionStorage
 */
const clearTokens = (): void => {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(REFRESH_KEY);
    sessionStorage.removeItem('_te_');
    sessionStorage.removeItem('_rte_');
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem('_te_');
    localStorage.removeItem('_rte_');
  } catch (error) {
    console.error('Error clearing tokens:', error);
  }
};

/**
 * Retrieves the access token from storage, automatically refreshing if expired
 * @returns The access token string, or empty string if refresh fails
 */
const isTabLocked = (): boolean => {
  try {
    return sessionStorage.getItem('sb_tab_locked') === '1';
  } catch {
    return false;
  }
};

export const getStoredToken = async (): Promise<string> => {
  if (isTabLocked()) {
    return '';
  }
  const accessToken = getStoredAccessToken();
  const accessExpiry = getTokenExpiry();

  if (!accessToken) {
    return '';
  }

  // If no expiry stored, assume token is valid
  if (!accessExpiry || accessExpiry === 0) {
    return accessToken;
  }

  const isExpired = isTokenExpired(accessExpiry);

  // If access token is still valid, return it
  if (!isExpired) {
    return accessToken;
  }

  // Access token expired, try to refresh
  try {
    const refreshedToken = await handleTokenRefresh();
    return refreshedToken || '';
  } catch (error) {
    console.error('Failed to refresh token:', error);
    return '';
  }
};

// Token refresh queue management to prevent multiple simultaneous refresh calls
let isRefreshing = false;
let failedQueue: Array<{ resolve: (value: any) => void; reject: (error: any) => void }> = [];

/**
 * Processes queued token refresh requests
 * @param error - Error to reject queued requests with, or null if successful
 * @param token - Refreshed token to resolve queued requests with, or null if error
 */
const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });

  failedQueue = [];
};

/**
 * Handles token refresh with queue management to prevent race conditions
 * If a refresh is already in progress, queues the request instead of starting a new refresh
 * @returns Promise that resolves with the refreshed access token
 */
const handleTokenRefresh = async (): Promise<string> => {
  if (isRefreshing) {
    return new Promise((resolve, reject) => {
      failedQueue.push({ resolve, reject });
    });
  }

  isRefreshing = true;

  try {
    const refreshedToken = await refreshAccessToken();
    processQueue(null, refreshedToken);
    return refreshedToken;
  } catch (error) {
    processQueue(error, null);
    throw error;
  } finally {
    isRefreshing = false;
  }
};

/**
 * Refreshes the access token using the refresh token
 * Handles token rotation (new refresh token may be provided)
 * @returns The new access token string, or empty string if refresh fails
 */
const refreshAccessToken = async (): Promise<string> => {
  try {
    const refreshToken = getStoredRefreshToken();
    const refreshExpiry = getRefreshTokenExpiry();
    const userId = sessionStorage.getItem('user_id');
    const isRefreshExpired = isTokenExpired(refreshExpiry);

    // Validate refresh token and user ID
    if (!refreshToken) {
      console.error('No refresh token found in storage');
      forceLogout();
      return '';
    }

    if (!userId) {
      console.error('No user_id found in storage');
      forceLogout();
      return '';
    }

    if (isRefreshExpired) {
      console.error('Refresh token is expired');
      forceLogout();
      return '';
    }

    // Call refresh endpoint
    // eslint-disable-next-line sonarjs/no-deprecated-apis
    const response = await client.auth.refreshToken({ // NOSONAR - SDK method uses deprecated signature, but this is the correct usage
      refresh_token: refreshToken
    });

    let newTokenData: any = null;

    if (response?.data?.data?.access_token) {
      newTokenData = response.data.data;
    } else if (response?.data?.access_token) {
      newTokenData = response.data;
    }

    if (newTokenData?.access_token) {
      // Decode tokens to get expiry times
      const accessDecoded = decodeJwt(newTokenData.access_token);
      const refreshDecoded = newTokenData.refresh_token ? decodeJwt(newTokenData.refresh_token) : null;

      const accessExpiry = accessDecoded?.exp as number;
      const newRefreshExpiry = refreshDecoded?.exp as number || refreshExpiry;

      // Store new tokens (handle token rotation - use new refresh token if provided)
      const tokenData: TokenData = {
        access_token: newTokenData.access_token,
        refresh_token: newTokenData.refresh_token || refreshToken,
        expires_at: accessExpiry,
        refresh_expires_at: newRefreshExpiry
      };

      storeTokenSecurely(tokenData);
      updateClientToken(newTokenData.access_token);

      return newTokenData.access_token;
    }

    throw new Error('Invalid refresh response - no token data received');
  } catch (error: any) {
    console.error('Token refresh failed:', error);

    // Only force logout on authentication errors (401, 403)
    if (error?.response?.status === 401 || error?.response?.status === 403) {
      forceLogout();
    }

    return '';
  }
};


/**
 * Updates the client's authentication token
 * @param token - The access token to set
 */
export const updateClientToken = (token: string) => {
  client.setAuth(token);
};

/**
 * Forces logout by clearing all tokens and user data, then redirects to login
 * Dispatches 'auth_token_expired' event for components to handle
 * Uses custom event for navigation to avoid full page refresh
 */
export const forceLogout = (): void => {
  clearTokens();
  updateClientToken('');

  // Clear all stored user and tenant data (only what we actually store)
  const keys = ['user_id', 'user_display_name', 'user_avatar', 'user_role'];
  keys.forEach(k => {
    sessionStorage.removeItem(k);
    localStorage.removeItem(k);
  });

  // Dispatch custom event for React Router navigation (prevents page refresh)
  globalThis.dispatchEvent(new CustomEvent('auth_token_expired', { detail: { navigate: true } }));

  // Fallback: Only use globalThis.location if no component handles the event within 100ms
  // This ensures we still redirect even if no component is listening
  setTimeout(() => {
    const pathname = globalThis.location?.pathname;
    if (!pathname) return;

    // Check if we're still on a non-login page (event wasn't handled)
    if (pathname !== '/login' && !pathname.startsWith('/login')) {
      globalThis.location.href = '/login';
    }
  }, 100);
};
/**
 * Validates that all required authentication data is present in storage
 * @returns Object with isValid boolean and array of missing field names
 */
export const validateAuthData = (): { isValid: boolean; missing: string[] } => {
  const requiredFields = [
    { key: 'user_id', name: 'User ID' }
  ];

  const missing: string[] = [];

  for (const field of requiredFields) {
    const value = sessionStorage.getItem(field.key) || localStorage.getItem(field.key);
    if (!value || value.trim() === '') {
      missing.push(field.name);
    }
  }

  return {
    isValid: missing.length === 0,
    missing
  };
};

// Patch SereniBaseClient to always send auth/tenant headers
// Set timeout to 5 minutes (300000ms) to handle file uploads and imports that may take longer
export const client = new SereniBaseClient({
  baseURL: `${API_BASE_URL}/api/v1`,
  timeout: 5 * 60 * 1000, // 5 minutes for file uploads/imports
  auth: {
    type: 'bearer',
    token: '' // Will be updated after login
  },
  headers: { 'workspace': '', 'base': '' },
});

/**
 * Sets up automatic token refresh on 401 errors
 * Listens to SDK's response-error events to detect token expiry and trigger refresh
 * The SDK's HttpClient emits 'response-error' events BEFORE formatting errors,
 * allowing us to catch 401 errors and refresh tokens automatically
 */
{
  // Track if we're already refreshing to prevent multiple refresh calls
  let isRefreshingToken = false;
  let failedQueue: Array<{ resolve: (value: any) => void; reject: (error: any) => void }> = [];

  // Listen to SDK's response-error event (fires BEFORE error formatting)
  client.on('response-error', async (error: any) => {
    // Check if it's a 401 token expiry error
    const is401 = error.response?.status === 401;
    const isTokenExpired = is401 && (
      error.response?.data?.error?.code === 'AUTH_VAL_1046' ||
      error.response?.data?.error?.code === 'AUTH_1046' ||
      error.response?.data?.meta?.code === 'AUTH_1046' ||
      error.message?.toLowerCase().includes('token expired') ||
      error.response?.data?.error?.message?.toLowerCase().includes('token expired')
    );

    if (isTokenExpired && !error.config?._retry) {
      // If we're already refreshing, queue this request
      if (isRefreshingToken) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        });
      }

      error.config = error.config || {};
      error.config._retry = true;
      isRefreshingToken = true;

      try {
        const refreshedToken = await handleTokenRefresh();

        if (refreshedToken) {
          updateClientToken(refreshedToken);

          // Process queued requests
          failedQueue.forEach(({ resolve }) => resolve(null));
          failedQueue = [];
        } else {
          console.error('Token refresh failed, no token returned');
          failedQueue.forEach(({ reject }) => reject(new Error('Token refresh failed')));
          failedQueue = [];
        }
      } catch (refreshError) {
        console.error('Token refresh error:', refreshError);
        failedQueue.forEach(({ reject }) => reject(refreshError));
        failedQueue = [];
      } finally {
        isRefreshingToken = false;
      }
    }
  });
}

/**
 * Wrapper for API calls that ensures a fresh token before making the call
 * If a 401 error occurs, attempts to refresh the token and retry the call once
 * @param apiCall - Function that returns a Promise for the API call
 * @returns Promise that resolves with the API response
 */
const makeAuthenticatedCall = async <T>(apiCall: () => Promise<T>): Promise<T> => {
  try {
    // Ensure we have a fresh token before making the call
    const token = await getStoredToken();
    if (token) {
      updateClientToken(token);
    }

    return await apiCall();
  } catch (error: any) {
    // If we get a 401, try to refresh token and retry once
    if (error?.response?.status === 401 || error?.status === 401) {
      try {
        const refreshedToken = await handleTokenRefresh();
        if (refreshedToken) {
          updateClientToken(refreshedToken);
          // Retry the API call with the new token
          return await apiCall();
        }
      } catch (refreshError) {
        console.error('Token refresh failed during retry:', refreshError);
      }
    }

    throw error;
  }
};


/**
 * Stores user data in sessionStorage for instant UI render
 */
function storeUserDataInSession(user: any): void {
  if (!user?.id) return;

  sessionStorage.setItem('user_id', user.id);
  if (user.display_name) {
    sessionStorage.setItem('user_display_name', user.display_name);
  }
  if (user.avatar) {
    sessionStorage.setItem('user_avatar', user.avatar);
  }
  if (user.timezone) {
    sessionStorage.setItem('timezone', user.timezone);
  }
  if (user.country) {
    sessionStorage.setItem('country', user.country);
  }
}

/**
 * Extracts role from decoded token and stores it in sessionStorage
 */
function extractAndStoreRole(accessDecoded: any): void {
  if (!accessDecoded?.roles) return;

  let role: string | null;
  if (typeof accessDecoded.roles === 'string') {
    role = accessDecoded.roles;
  } else if (Array.isArray(accessDecoded.roles)) {
    role = accessDecoded.roles[0];
  } else {
    role = null;
  }

  if (role) {
    sessionStorage.setItem('user_role', role);
  }
}

/**
 * Processes and stores authentication tokens
 */
function processAndStoreTokens(response: any): any {
  const accessDecoded = decodeJwt(response.data.token.access_token);
  const refreshDecoded = response.data.token.refresh_token ? decodeJwt(response.data.token.refresh_token) : null;

  const tokenData: TokenData = {
    access_token: response.data.token.access_token,
    refresh_token: response.data.token.refresh_token || '',
    expires_at: accessDecoded?.exp,
    refresh_expires_at: refreshDecoded?.exp
  };

  // Store tokens securely
  storeTokenSecurely(tokenData);
  updateClientToken(response.data.token.access_token);

  return accessDecoded;
}

export async function login(params: LoginParams) {
  const response: any = await client.auth.login(params);
  if (!response) {
    throw new Error(response.message || 'Login failed');
  }

  if (response?.data?.token?.access_token) {
    const accessDecoded = processAndStoreTokens(response);
    storeUserDataInSession(response.data.user);
    extractAndStoreRole(accessDecoded);

    // Validate that all required auth data is present
    const validation = validateAuthData();
    if (!validation.isValid) {
      console.error('Login validation failed - missing:', validation.missing);
    }
  }
  return response;
}

/**
 * Logs out the user by calling the logout API to expire tokens on the backend,
 * then clears all local tokens and client authentication
 * Always clears local tokens even if the API call fails
 */
export const logout = async (): Promise<void> => {
  try {
    // Get current refresh token BEFORE clearing it (needed for logout API call)
    const refreshToken = getStoredRefreshToken();

    // Call logout API to expire token on backend (if we have a refresh token)
    if (refreshToken) {
      try {
        await client.auth.logout({ token: refreshToken });
      } catch (error: any) {
        console.error('Logout API call failed:', error);
      }
    }
  } catch (error) {
    console.error('Error during logout:', error);
  } finally {
    // Always clear local tokens and client token, regardless of API call result
    clearTokens();
    updateClientToken('');
  }
};


export async function verifyOtp(params: VerifyOtpParams) {
  try {
    const response = await client.auth.verifyOtp(params);
    return response;
  } catch (error: any) {
    throw new Error(error?.message || 'OTP verification failed');
  }
}

export async function resendOtp(params: ResendOtpParams) {
  try {
    const response = await client.auth.resendOtp(params);
    return response;
  } catch (error: any) {
    throw new Error(error?.message || 'Failed to resend OTP');
  }
}

export async function forgotPassword(params: { email: string }) {
  try {
    const response = await client.auth.forgotPassword(params);
    return response;
  } catch (error: any) {
    throw new Error(error?.message || 'Failed to send reset password email');
  }
}

export async function resetPassword(params: { token: string; new_password: string }) {
  try {
    const response = await client.auth.resetPassword(params);
    return response;
  } catch (error: any) {
    throw new Error(error?.message || 'Failed to reset password');
  }
}

// WorkspaceService wrappers with auth/tenant headers
export async function createWorkspaceService(params: WorkspaceBaseInput) {
  return await makeAuthenticatedCall(() => client.workspace.create(params));
}

export async function getAllWorkspacesService() {
  const validation = validateAuthData();
  if (!validation.isValid) {
    throw new Error(`Missing required authentication data: ${validation.missing.join(', ')}`);
  }

  try {
    // Use userService.getWorkspaces() instead of workspace.getAll()
    // This gets workspaces for the current user
    const result = await makeAuthenticatedCall(() => client.userService.getWorkspaces());
    return result;
  } catch (error: any) {
    // Check if it's a schema-related error
    if (error.message?.includes('schema') || error.status === 400) {
      throw new Error('Workspace access denied. Please log in again to refresh your session.');
    }

    throw error;
  }
}

export async function getWorkspaceByIdService(id: string) {
  return await makeAuthenticatedCall(() => client.workspace.getById(id));
}

// Public API status of a base; public_id, base_path and enabled_at are set once it has been turned on
export interface BaseApiStatus {
  base_id: string;
  enabled: boolean;
  public_id?: string;
  base_path?: string;
  enabled_at?: string;
  // Per-feature settings; the base management switch lives here
  settings?: BaseApiSettings;
}

// Base management: the schema write APIs (tables, columns, constraints, primary key). Off by default.
export interface BaseManagementSettings {
  enabled: boolean;
  // The user who turned it on; schema writes through the API are made in this user's name
  enabled_by?: string;
  // That user's current name; missing when the account is gone
  enabled_by_name?: string;
  enabled_at?: string;
}

// User management: the app user routes of the base API (/users). Off by default.
export interface UserManagementSettings {
  enabled: boolean;
  enabled_by?: string;
  // That user's current name; missing when the account is gone
  enabled_by_name?: string;
  enabled_at?: string;
}

export interface BaseApiSettings {
  base_management: BaseManagementSettings;
  // Missing from servers that don't have the feature yet
  user_management?: UserManagementSettings;
  // Who may open the base's API docs; missing from servers that don't have the setting yet
  docs?: { private: boolean };
}

export type BaseApiFeature = 'base_management' | 'user_management';

// Signed paths of a base's docs on the API server; they stop working at expires_at
export interface DocsLink {
  docs: string;
  redoc: string;
  openapi: string;
  postman: string;
  expires_at: string;
}

// The SDK has no methods for the base API endpoints yet, so they go through the base service's HTTP client.
const baseHttp = () => (client.baseService as unknown as {
  http: {
    get: <T>(url: string) => Promise<StandardResponse<T>>;
    post: <T>(url: string, data?: unknown) => Promise<StandardResponse<T>>;
    patch: <T>(url: string, data?: unknown) => Promise<StandardResponse<T>>;
  };
}).http;

// GET /base/:id/api
export async function getBaseApiService(id: string) {
  return await makeAuthenticatedCall(() => baseHttp().get<BaseApiStatus>(`/base/${id}/api`));
}

// POST /base/:id/api/enable; owner and co-owner only
export async function enableBaseApiService(id: string) {
  return await makeAuthenticatedCall(() => baseHttp().post<BaseApiStatus>(`/base/${id}/api/enable`));
}

// PATCH /base/:id/api/settings; owner and co-owner only. Only the features sent change.
export async function updateBaseApiSettingsService(id: string, settings: Partial<Record<BaseApiFeature, { enabled: boolean }>>) {
  return await makeAuthenticatedCall(() => baseHttp().patch<BaseApiStatus>(`/base/${id}/api/settings`, settings));
}

// PATCH /base/:id/api/settings: whether the docs are for everyone with the address, or only with a link
export async function setDocsPrivateService(id: string, isPrivate: boolean) {
  return await makeAuthenticatedCall(() => baseHttp().patch<BaseApiStatus>(`/base/${id}/api/settings`, { docs: { private: isPrivate } }));
}

// GET /base/:id/api/docs-link: a link to the docs for the signed-in user, for an hour
export async function getDocsLinkService(id: string) {
  return await makeAuthenticatedCall(() => baseHttp().get<DocsLink>(`/base/${id}/api/docs-link`));
}

// POST /base/:id/api/docs-link: a link for someone without an account; owner and co-owner only
export async function createDocsLinkService(id: string, days: number) {
  return await makeAuthenticatedCall(() => baseHttp().post<DocsLink>(`/base/${id}/api/docs-link`, { days }));
}

// What a log entry of the base API carries. Entries are the log service's own, sent as they are; fields holds the
// request: its route, status, timing and, for a failed call, the error with a plain explanation and what to do.
export interface BaseApiLogFields {
  event?: string;
  key?: string;
  api?: string;
  path?: string;
  method?: string;
  base_id?: string;
  status?: number;
  duration_ms?: number;
  request_id?: string;
  table?: string;
  error_code?: string;
  error_message?: string;
  friendly?: string;
  suggestion?: string;
  record_count?: number;
  request?: Record<string, unknown>;
  response?: Record<string, unknown>;
  request_truncated?: boolean;
  response_truncated?: boolean;
}

export interface BaseApiLogEntry {
  timestamp: string;
  level: string;
  message: string;
  service: string;
  labels?: Record<string, string>;
  fields?: BaseApiLogFields;
}

// One page of GET /base/:id/api/logs; next_cursor is set while there are older entries
export interface BaseApiLogsPage {
  query?: string;
  count: number;
  entries: BaseApiLogEntry[];
  next_cursor?: string;
}

// GET /base/:id/api/logs/count
export interface BaseApiLogsCount {
  query?: string;
  count: number;
  start?: string;
  end?: string;
}

// Filters of the log endpoints. The base and the service are never sent: the backend takes them from the base.
export interface BaseApiLogFilters {
  level?: string;
  status?: string | number;
  method?: string;
  request_id?: string;
  table?: string;
  error_code?: string;
  search?: string;
  start?: string;
  end?: string;
  limit?: number;
  direction?: 'backward' | 'forward';
  cursor?: string;
}

// The query string of the log endpoints; empty filters are left out
export const buildBaseApiLogQuery = (filters: BaseApiLogFilters): string => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      params.set(key, String(value));
    }
  });
  const query = params.toString();
  return query ? `?${query}` : '';
};

// GET /base/:id/api/logs; owners, co-owners and workspace maintainers
export async function getBaseApiLogsService(id: string, filters: BaseApiLogFilters = {}) {
  return await makeAuthenticatedCall(() =>
    baseHttp().get<BaseApiLogsPage>(`/base/${id}/api/logs${buildBaseApiLogQuery(filters)}`)
  );
}

// GET /base/:id/api/logs/count; the same filters, without paging
export async function countBaseApiLogsService(id: string, filters: BaseApiLogFilters = {}) {
  const { limit: _limit, direction: _direction, cursor: _cursor, ...rest } = filters;
  return await makeAuthenticatedCall(() =>
    baseHttp().get<BaseApiLogsCount>(`/base/${id}/api/logs/count${buildBaseApiLogQuery(rest)}`)
  );
}

// Origin the backend is served from; VITE_API_BASE_URL is empty when nginx serves both on one origin
export const getApiOrigin = () => API_BASE_URL || window.location.origin;

export async function getWorkspacesByUser() {
  return await makeAuthenticatedCall(() => client.userService.getWorkspaces());
}

export async function updateWorkspaceService(id: string, params: any) {
  return await makeAuthenticatedCall(() => client.workspace.update(id, params));
}

export async function deleteWorkspaceService(id: string) {
  return await makeAuthenticatedCall(() => client.workspace.delete(id));
}

export async function getBasesByWorkspaceIdService(id: string) {
  return await makeAuthenticatedCall(() => client.workspace.getBasesByWorkspaceId(id));
}

export async function getWorkspaceMembersService(workspaceId: string) {
  return await makeAuthenticatedCall(() => client.workspace.getMembersWithRoles(workspaceId));
}

export async function removeUserFromWorkspaceService(workspaceId: string, params: { user_id: string }) {
  return await makeAuthenticatedCall(() => client.workspace.removeUserFromWorkspace(workspaceId, params));
}

// BaseService wrappers with auth/tenant headers
// meta (base-level format defaults) is sent by the SDK as a JSON string form field
export async function createBaseService(params: any) {
  return await makeAuthenticatedCall(() => client.baseService.create(params));
}

export async function getBaseByIdService(id: string) {
  return await makeAuthenticatedCall(() => client.baseService.getById(id));
}

export async function getTablesByBaseIdService(id: string) {
  return await makeAuthenticatedCall(() => client.baseService.getTablesByBaseId(id));
}

export async function updateBaseService(id: string, params: any) {
  return await makeAuthenticatedCall(() => client.baseService.update(id, params));
}

export async function deleteBaseService(id: string) {
  return await makeAuthenticatedCall(() => client.baseService.delete(id));
}

export async function getBaseMembersService(baseId: string) {
  return await makeAuthenticatedCall(() => client.baseService.getMembersWithRoles(baseId));
}

export async function bulkAddBaseMembersService(baseId: string, params: {
  workspaceId: string;
  members: Array<{
    user_id: string;
    role: string;
  }>;
}) {
  // Transform to BulkAddBaseMembersRequest format
  // When bases are provided, role should be empty string
  const bulkRequest = {
    members: params.members.map(m => ({
      user_id: m.user_id,
      memberships: [{
        workspace_id: params.workspaceId,
        role: '', // Empty when bases are provided
        bases: [{
          base_id: baseId,
          role: m.role // base-member or base-read
        }]
      }]
    }))
  };
  return await makeAuthenticatedCall(() => client.baseService.bulkAddMembers(baseId, bulkRequest));
}

export async function removeUserFromBaseService(baseId: string, params: { user_id: string }) {
  return await makeAuthenticatedCall(() => client.baseService.removeUserFromBase(baseId, params));
}

// TableService wrappers with auth/tenant headers
export async function createTableService(params: any) {
  return await makeAuthenticatedCall(() => client.tableService.create(params));
}

export async function getTableByIdService(id: string, options?: any) {
  return await makeAuthenticatedCall(() => client.tableService.getById(id, options));
}

// User Profile Services
export async function getUserProfileByIDService(id: string) {
  return await makeAuthenticatedCall(() => client.userService.getProfile(id));
}

export async function updateUserProfileService(id: string, params: any, avatarFile?: File) {
  return await makeAuthenticatedCall(() => client.userService.updateProfile(id, params, avatarFile));
}

export async function getUserRolesAndAccessService(userId: string, scopeId?: string) {
  return await makeAuthenticatedCall(() => client.userService.getUserRolesAndAccess(userId, scopeId));
}

export async function changePasswordService(id: string, params: any) {
  return await makeAuthenticatedCall(() => client.userService.changePassword(id, params));
}

export async function removeAvatarService(id: string) {
  return await makeAuthenticatedCall(() => client.userService.removeAvatar(id));
}

export async function bulkAddMembersService(workspaceId: string, params: {
  members: Array<{
    user_id: string;
    memberships: Array<{
      workspace_id: string;
      role: string;
      bases?: Array<{
        base_id: string;
        role: string;
      }>;
    }>;
  }>;
}) {
  return await makeAuthenticatedCall(() => client.workspace.bulkAddMembers(workspaceId, params));
}

export async function updateTableService(id: string, params: any) {
  return await makeAuthenticatedCall(() => client.tableService.update(id, params));
}

export async function deleteTableService(id: string) {
  return await makeAuthenticatedCall(() => client.tableService.delete(id));
}

export async function getColumnsByTableIdService(id: string) {
  return await makeAuthenticatedCall(() => client.tableService.getColumnsByTableId(id));
}

// Field/Column Service wrappers
export async function createFieldService(params: any) {
  return await makeAuthenticatedCall(() => client.tableService.addColumn(params));
}

export async function getFieldByIdService(id: string) {
  return await makeAuthenticatedCall(() => client.tableService.getColumnById(id));
}

export async function updateFieldService(id: string, params: any) {
  return await makeAuthenticatedCall(() => client.tableService.updateColumn(id, params));
}

export async function deleteFieldService(id: string) {
  return await makeAuthenticatedCall(() => client.tableService.deleteColumn(id));
}

// How many records have this field empty / filled; GET /column/:id/empty-count.
// The SDK has no method for this endpoint yet, so it goes through the column service's HTTP client.
export async function getFieldEmptyCountService(id: string) {
  const http = (client.columnService as unknown as {
    http: { get: <T>(url: string) => Promise<{ data?: T }> };
  }).http;
  return await makeAuthenticatedCall(() => http.get<{ empty: number; filled: number }>(`/column/${id}/empty-count`));
}

export async function resetFieldService(params: any) {
  return await makeAuthenticatedCall(() => client.columnService.reset(params));
}

export async function bulkUpdateFieldService(params: any) {
  return await makeAuthenticatedCall(() => client.columnService.bulkUpdate(params));
}

export async function trimWhitespaceService(params: {
  model_id: string;
  columns: string[];
  trim_mode: 'trim_both' | 'trim_leading' | 'trim_trailing' | 'collapse_spaces';
}) {
  return await makeAuthenticatedCall(() => client.columnService.trimWhitespace(params));
}

export async function caseNormalizeService(params: {
  model_id: string;
  columns: string[];
  case_format: 'lowercase' | 'uppercase' | 'title_case' | 'sentence_case';
}) {
  return await makeAuthenticatedCall(() => client.columnService.caseNormalize(params));
}

export async function findReplaceService(params: {
  model_id: string;
  columns: string[];
  find_value: string;
  replace_value: string;
  match_type: 'match_case' | 'ignore_case' | 'match_entire_value';
}) {
  return await makeAuthenticatedCall(() => client.columnService.findReplace(params));
}

export async function mergeColumnsService(params: {
  model_id: string;
  columns: string[];
  new_column_title?: string;
  merge_format: 'space' | 'comma' | 'dash' | 'custom';
  custom_separator?: string;
  keep_original_column: boolean;
  add_at_end: boolean;
}) {
  return await makeAuthenticatedCall(() => client.columnService.mergeColumns(params));
}

export async function removeDuplicatesService(params: {
  model_id: string;
  columns: string[];
  duplicate: 'remove_row' | 'remove_duplicates' | 'remove_duplicates_matchCase';
  keep_rule: 'keep_first' | 'keep_last' | 'keep_latest_updated';
}) {
  return await makeAuthenticatedCall(() => client.columnService.removeDuplicates(params));
}

export async function fuzzyDuplicatesService(params: {
  model_id: string;
  columns: string[];
  threshold: 'low' | 'medium' | 'high';
  duplicate: 'remove_row' | 'remove_duplicates';
  keep_rule: 'keep_first' | 'keep_last' | 'keep_latest_updated';
  deduplication_mode?: 'automatic' | 'manual';
  row_actions?: Record<string, 'keep' | 'delete' | 'clear' | 'none'>;
}) {
    return await makeAuthenticatedCall(() => client.columnService.fuzzyDuplicates(params));
}

export async function removeSpecialCharactersService(params: {
  model_id: string;
  columns: string[];
  special_characters_type: 'symbols' | 'currency_symbols' | 'brackets' | 'punctuation' | 'custom';
  custom?: string[]
}) {
  return await makeAuthenticatedCall(() => client.columnService.removeSpecialCharacters(params));
}

export async function extractSubstringService(params: {
  model_id: string;
  column_id: string;
  extraction_method: 'extraction_type' | 'between_characters';
  extraction_type: 'email' | 'keywords' | 'mentions' | 'tags' | 'url' | 'domain' | 'emoji' | 'phone' | 'prefix';
  start_after?: string;
  end_before?: string;
  keep_original_column: boolean;
  add_at_end: boolean;
}) {
  return await makeAuthenticatedCall(() => client.columnService.extractSubstring(params));
}

export async function removeFormattingService(params: {
  model_id: string;
  columns: string[];
  formatting: 'currency' | 'percentage' | 'separator' | 'phone' | 'date' | 'custom';
  custom_pattern?: string[];
}) {
  return await makeAuthenticatedCall(() => client.columnService.removeFormatting(params));
}

export async function splitColumnService(params: {
  model_id: string;
  column_id: string;
  split_by: 
    | { type: 'separator'; config: { separator: string } }
    | { type: 'fixed_length'; config: { action: 'before' | 'after'; value: number } }
    | { type: 'pattern'; config: { pattern: string } };
  keep_original: boolean;
  where: 'next' | 'end';
  limit?: number;
}) {
  return await makeAuthenticatedCall(() => client.columnService.splitColumn(params));
}

// Split Table: rows or columns are split off a table into a new table (see docs/SPLIT_TABLE_PLAN.md).
// Without a name the server gives the new table the next free one; `name_only` (preview) only gives or checks the name.
export type SplitTableParams = Omit<SplitTableRequest, 'new_table_title'> & { new_table_title?: string; name_only?: boolean };

export async function previewSplitTableService(tableId: string, params: SplitTableParams) {
  return await makeAuthenticatedCall(() => client.tableService.splitPreview(tableId, params as SplitTableRequest));
}

export async function splitTableService(tableId: string, params: SplitTableParams) {
  return await makeAuthenticatedCall(() => client.tableService.split(tableId, params as SplitTableRequest));
}

// Merge Tables: tables are combined into a new table or into one of them (see docs/MERGE_TABLES_PLAN.md)
export type MergeTablesParams = MergeTablesRequest & { name_only?: boolean };

export async function previewMergeTablesService(tableId: string, params: MergeTablesParams) {
  return await makeAuthenticatedCall(() => client.tableService.mergePreview(tableId, params));
}

export async function mergeTablesService(tableId: string, params: MergeTablesParams) {
  return await makeAuthenticatedCall(() => client.tableService.merge(tableId, params));
}

// View Service wrappers
export async function createViewService(params: any) {
  return await makeAuthenticatedCall(() => client.tableService.createView(params));
}

export async function getViewByIdService(id: string) {
  return await makeAuthenticatedCall(() => client.tableService.getViewById(id));
}

export async function getAllViewsService() {
  return await makeAuthenticatedCall(() => client.tableService.getAllViews());
}

export async function updateViewService(id: string, params: any) {
  return await makeAuthenticatedCall(() => client.tableService.updateView(id, params));
}

export async function deleteViewService(id: string) {
  return await makeAuthenticatedCall(() => client.tableService.deleteView(id));
}

export async function getViewsByModelIdService(id: string) {
  return await makeAuthenticatedCall(() => client.tableService.getViewsByModelId(id));
}

export async function addRow(params: {
  model_id: string;
  rows?: Array<Record<string, any>>;
  created_by?: string;
  updated_by?: string;
}): Promise<any> {
  return await makeAuthenticatedCall(() => client.tableService.createRow(params));
}

// POST /row/data/insert as an upsert: without row_id it creates a record with values (column ID -> value;
// every primary key field is required), with row_id it updates that record. All values are saved together.
export async function upsertRowService(params: UpsertRow): Promise<StandardResponse<UpsertRowResult>> {
  return await makeAuthenticatedCall(() => client.rowService.upsert(params));
}

export async function deleteRowService(params: { model_id: string; row_id: string }) {
  return await makeAuthenticatedCall(() => client.tableService.deleteRow(params));
}

export async function bulkDeleteRowService(params: { model_id: string; row_ids: string[] }) {
  return await makeAuthenticatedCall(() => client.tableService.bulkDeleteRow(params));
}

export async function insertRowDataService(params: { model_id: string; column_id: string; row_id: string; value: any }) {
  return await makeAuthenticatedCall(() => client.tableService.insertRowData(params));
}

export async function updateRowDataService(params: { model_id: string; row_id: string; values: Record<string, any> }) {
  return await makeAuthenticatedCall(() => client.rowService.update(params));
}

export async function getAllRecordsService(id: string, options?: { pageNumber?: number; pageLimit?: number }) {
  const queryOptions = options
    ? { page: options.pageNumber, page_size: options.pageLimit }
    : undefined;
  return await makeAuthenticatedCall(() => client.tableService.getAllRecords(id, queryOptions));
}

export async function insertRelationDataService(params: { model_id: string; column_id: string; source_row_id: string; target_row_id: string; action: 'link' | 'unlink' }) {
  return await makeAuthenticatedCall(() => client.tableService.insertRelationData(params));
}

export async function addAttachmentService(params: {
  model_id: string;
  column_id: string;
  row_id: string;
  files: File[];
  onProgress?: (progressEvent: ProgressEvent) => void;
}) {
  return await makeAuthenticatedCall(() => client.tableService.addAttachment(params, params.onProgress));
}

export async function removeAttachmentsService(params: { model_id: string; column_id: string; row_id: string; attachments: string[] }) {
  return await makeAuthenticatedCall(() => client.tableService.removeAttachments(params));
}

export async function updateAttachmentService(params: { model_id: string, column_id: string, row_id: string, asset_id: string, content: { title?: string } }) {
  return await makeAuthenticatedCall(() => client.tableService.updateAttachment(params));
}

export async function addImageService(files: File[], onProgress?: (progressEvent: ProgressEvent) => void) {
  return await makeAuthenticatedCall(() => client.assetService.addImage({ files }, onProgress));
}

export async function importService(
  params: {
    base_id?: string; // Optional: required from sidebar, optional from home page
    workspace_id: string;
    order_index: number;
    file: File;
    config: any;
  },
  onProgress?: (progressEvent: ProgressEvent) => void
) {
  return await makeAuthenticatedCall(() => client.tableService.import(params as any, onProgress));
}


// Base export, import and the background jobs they run as (the SDK's transferService). The cancel signal of a call is
// the AbortSignal of the caller.
type TransferSignal = AbortSignal | undefined;

export const getExportDependenciesService = (baseId: string, signal?: TransferSignal) =>
  makeAuthenticatedCall(() => client.transferService.getExportDependencies(baseId, { signal }));

export const exportBaseService = (baseId: string, options: Parameters<typeof client.transferService.exportBase>[1], signal?: TransferSignal) =>
  makeAuthenticatedCall(() => client.transferService.exportBase(baseId, options, { signal }));

export const getExportJobService = (jobId: string, signal?: TransferSignal) =>
  makeAuthenticatedCall(() => client.transferService.getExportJob(jobId, { signal }));

export const downloadExportJobService = (jobId: string, signal?: TransferSignal) =>
  makeAuthenticatedCall(() => client.transferService.downloadExportJob(jobId, { signal }));

export const importBaseService = (
  workspaceId: string,
  files: File | File[],
  options: Parameters<typeof client.transferService.importBase>[2],
  signal?: TransferSignal
) => makeAuthenticatedCall(() => client.transferService.importBase(workspaceId, files, options, { signal }));

export const getImportJobService = (jobId: string, signal?: TransferSignal) =>
  makeAuthenticatedCall(() => client.transferService.getImportJob(jobId, { signal }));

export const downloadImportLogService = (jobId: string, signal?: TransferSignal) =>
  makeAuthenticatedCall(() => client.transferService.downloadImportLog(jobId, { signal }));

export const listTransferJobsService = (workspaceId: string, signal?: TransferSignal) =>
  makeAuthenticatedCall(() => client.transferService.listJobs(workspaceId, { signal }));

export const deleteTransferJobService = (job: { id: string; type: 'export' | 'import' }, signal?: TransferSignal) =>
  makeAuthenticatedCall(() => client.transferService.deleteJob(job, { signal }));


const updateClientHeaders = (workspaceId?: string | null, baseId?: string | null) => {
  const headers: Record<string, string> = {};

  if (workspaceId !== undefined) {
    headers['workspace'] = workspaceId || '';
  }
  if (baseId !== undefined) {
    headers['base'] = baseId || '';
  }

  // setHeaders merges, so this will preserve other headers
  client.setHeaders(headers);
};

export const updateClientWorkspaceAndBase = (workspaceId: string | null, baseId: string | null) => {
  updateClientHeaders(workspaceId, baseId);
};

export const initializeClientToken = async () => {
  try {
    const token = await getStoredToken();
    if (token) {
      updateClientToken(token);
    }

    // Initialize workspace and base from navigation store if available
    try {
      const { useNavigationStore } = await import('../stores/navigationStore');
      const navState = useNavigationStore.getState();
      if (navState.selectedWorkspaceId || navState.selectedBaseId) {
        updateClientWorkspaceAndBase(navState.selectedWorkspaceId, navState.selectedBaseId);
      }
    } catch (navError) {
      console.warn('Navigation store initialization failed:', navError);
    }
  } catch (error) {
    console.error('Failed to initialize client token:', error);
  }
};

export const isAuthenticated = async (): Promise<boolean> => {
  if (isTabLocked()) return false;
  const token = await getStoredToken();
  const userId = sessionStorage.getItem('user_id') || localStorage.getItem('user_id');
  return !!(token && userId);
};

export async function getTenantUsersService() {
  return await makeAuthenticatedCall(() => client.userService.listUsers());
}

export async function getUsersForAssignService() {
  return await makeAuthenticatedCall(() => client.userService.listUsersForAssign());
}

export async function addUserService(userData: {
  firstname: string;
  lastname: string;
  email: string;
  profile_pic?: File;
  is_coowner?: boolean;
  membership?: Array<{
    workspace_id: string;
    role: string;
    bases?: Array<{
      base_id: string;
      role: string;
    }>;
  }>;
}) {
  return await makeAuthenticatedCall(() => client.userService.addUser(userData));
}

export async function editUserService(userData: {
  user_id: string;
  firstname?: string;
  lastname?: string;
  profile_pic?: File;
  is_coowner?: boolean;
  membership?: Array<{
    workspace_id: string;
    role: string;
    bases?: Array<{
      base_id: string;
      role: string;
    }>;
  }>;
}) {
  return await makeAuthenticatedCall(() => client.userService.editUser(userData));
}

export async function deactivateTenantUserService(userId: string) {
  return await makeAuthenticatedCall(() => client.userService.deactivateUser({ user_id: userId }));
}

export async function activateTenantUserService(userId: string) {
  return await makeAuthenticatedCall(() => client.userService.activateUser({ user_id: userId }));
}

export async function removeUserService(userId: string) {
  return await makeAuthenticatedCall(() => client.userService.removeUser({ user_id: userId }));
}

export async function getOrganizationService() {
  return await makeAuthenticatedCall(() => client.organization.getAll());
}

export async function updateOrganizationService(orgId: string, updateData: { name: string, description: string }) {
  return await makeAuthenticatedCall(() => client.organization.update(orgId, updateData));
}



// =========================
// Automations (triggers & webhooks)
// =========================

export type { Automation, AutomationValidationResult } from 'serenibase-sdk';

export async function getAutomationsService(tableId: string) {
  return await makeAuthenticatedCall(() => client.automationService.list(tableId));
}

export async function createAutomationService(params: CreateAutomation) {
  return await makeAuthenticatedCall(() => client.automationService.create(params));
}

export async function updateAutomationService({ id, ...params }: { id: string; title: string; context: string; event?: string }) {
  return await makeAuthenticatedCall(() => client.automationService.update(id, params));
}

// Applies the saved query in Postgres
export async function runAutomationService(id: string) {
  return await makeAuthenticatedCall(() => client.automationService.run(id));
}

// Runs the query as typed (saved or not) in a rolled-back transaction; nothing is changed.
// id is set when editing, so the query is checked as a replacement of what that entry installed.
export async function validateAutomationService(params: ValidateAutomation) {
  return await makeAuthenticatedCall(() => client.automationService.validate(params));
}

export async function deleteAutomationService(id: string) {
  return await makeAuthenticatedCall(() => client.automationService.delete(id));
}

// =========================
// Primary key
// =========================

// PrimaryKeyViolation is returned in error.details (PKY_1004) when existing records don't satisfy a new key
export type { PrimaryKey, PrimaryKeyColumn, PrimaryKeyViolation } from 'serenibase-sdk';

export async function getPrimaryKeyService(tableId: string) {
  return await makeAuthenticatedCall(() => client.tableService.getPrimaryKey(tableId));
}

export async function updatePrimaryKeyService({ tableId, columnIds }: { tableId: string; columnIds: string[] }) {
  return await makeAuthenticatedCall(() => client.tableService.updatePrimaryKey(tableId, columnIds));
}

// =========================
// Table constraints (unique keys and check constraints)
// =========================

export type { TableConstraint, TableConstraintType, ConstraintCheckResult, ConstraintColumn } from 'serenibase-sdk';

export async function getTableConstraintsService(tableId: string, type: TableConstraintType) {
  return await makeAuthenticatedCall(() => client.constraintService.list(tableId, type)) as StandardResponse<TableConstraint[]>;
}

// Checks existing records against the columns, or the check condition, without changing anything
export async function checkTableConstraintService(params: CheckTableConstraint) {
  return await makeAuthenticatedCall(() => client.constraintService.check(params)) as StandardResponse<ConstraintCheckResult>;
}

export async function createTableConstraintService(params: CreateTableConstraint) {
  return await makeAuthenticatedCall(() => client.constraintService.create(params)) as StandardResponse<TableConstraint>;
}

export async function updateTableConstraintService({ id, ...params }: UpdateTableConstraint & { id: string }) {
  return await makeAuthenticatedCall(() => client.constraintService.update(id, params)) as StandardResponse<TableConstraint>;
}

export async function deleteTableConstraintService(id: string) {
  return await makeAuthenticatedCall(() => client.constraintService.delete(id));
}
