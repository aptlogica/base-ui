// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Developer section: types of the sereni-base app-auth routes (dto.AppAuthStatus)

export type AppAuthState = 'off' | 'enabling' | 'on' | 'failed';

export interface BaseApiInfo {
  base_id: string;
  enabled: boolean;
  public_id?: string;
  base_path?: string;
  enabled_at?: string;
}

export interface AppLoginStatus {
  realm_id?: string;
  status: string;
  enabled_at?: string;
  other_bases_on: number;
}

export interface TableRef {
  id: string;
  title: string;
}

export interface AppGrantsStatus {
  state: 'in_step' | 'pending';
  tables: number;
  pending_tables: TableRef[];
  unsupported_tables?: TableRef[];
  last_error?: string;
}

export type ChecklistKey = 'api_on' | 'keys_made' | 'rules_set' | 'grants_in_step' | 'login_settings_saved';

export interface ChecklistItem {
  key: ChecklistKey;
  done: boolean;
  pending?: boolean;
  detail: string;
}

export interface AppAuthWarning {
  kind: 'grants_pending' | 'table_name_unsupported' | string;
  table_id?: string;
  message: string;
}

/** A service the server works with, as last checked */
export interface ServiceStatus {
  key: string;
  name: string;
  state: 'ok' | 'not_set' | 'unreachable';
  /** What is wrong and what doesn't work because of it */
  message?: string;
}

export interface AppAuthStatus {
  base_id: string;
  base_title: string;
  workspace_id: string;
  workspace_title: string;
  state: AppAuthState;
  last_error?: string;
  configured: boolean;
  api: BaseApiInfo;
  app_login: AppLoginStatus;
  grants: AppGrantsStatus;
  checklist: ChecklistItem[];
  warnings: AppAuthWarning[];
  /** The first active public key, for the Connect snippet */
  public_key?: string;
  /** Missing from servers that don't check their services yet */
  services?: ServiceStatus[];
}

// Screens of the Developer section, in menu order; the screen is part of the URL
export type DeveloperScreen =
  | 'overview'
  | 'keys'
  | 'docs'
  | 'reference'
  | 'login'
  | 'rules'
  | 'users'
  | 'test'
  | 'logs'
  | 'requests'
  | 'storage';

// ---- Screen 2: API keys (dto.APIKey) ----

export type ApiKeyKind = 'public' | 'secret';

export interface ApiKey {
  id: string;
  name: string;
  kind: ApiKeyKind;
  prefix: string;
  /** Full value of a public key; secret keys are never sent again */
  value?: string;
  schema_write: boolean;
  users_manage: boolean;
  status: 'active' | 'revoked' | 'expired';
  created_at: string;
  created_by?: string;
  /** The creator's current name; missing when the account is gone */
  created_by_name?: string;
  last_used_at?: string;
  usage_count: number;
  expires_at?: string;
  revoked_at?: string;
}

export interface CreateApiKeyRequest {
  name: string;
  kind: ApiKeyKind;
  /** 30, 90, 365, or 0 for never */
  expires_in_days: number;
  schema_write: boolean;
  users_manage: boolean;
}

export interface CreatedApiKey {
  key: ApiKey;
  /** The full key, shown once */
  secret: string;
}

// ---- Screen 3 and 3b: Login settings and user profile ----

export type EmailTemplateKind = 'verify_email' | 'reset_password' | 'welcome' | 'invite';

export interface EmailTemplate {
  kind: EmailTemplateKind;
  subject: string;
  body_html: string;
  custom: boolean;
}

export interface UserAttribute {
  name: string;
  required: boolean;
  /** Shown on the sign-up form; false = only admins fill it */
  signup: boolean;
  max_length?: number;
  max_values?: number;
  pattern?: string;
  options?: string[];
}

export interface UserProfile {
  first_name_required: boolean;
  last_name_required: boolean;
  attributes: UserAttribute[];
}

export type TokenUserField = 'username' | 'email' | 'email_verified' | 'name' | 'given_name' | 'family_name';

export interface WorkspaceLoginSettings {
  signup_enabled: boolean;
  require_email_verification: boolean;
  sender_name: string;
  /** Opening the invite link also confirms the email address */
  verify_invited_users: boolean;
  /** The email of a user added with a password counts as confirmed */
  verify_added_users: boolean;
  /** How long links in emails work: 1-30 days, 1-30 days and 1-72 hours */
  invite_link_days: number;
  verify_link_days: number;
  reset_link_hours: number;
  min_password_length: number;
  require_letter_and_digit: boolean;
  /** 0 = off */
  lockout_failures: number;
  session_days: number;
  /** 0 = no limit */
  max_devices: number;
  access_token_minutes: number;
  /** The user's details in the access token: TokenUserField, or "attribute:<name>" for a custom attribute */
  token_user_fields: string[];
  /** The user's roles in the app are in its access token; a changed role then counts from the next token on */
  token_roles: boolean;
  templates: EmailTemplate[];
  user_profile: UserProfile;
  /** Who may use each app of the workspace */
  app_access: AppAccess;
  /** The last "give current users access" run, while one is known */
  access_job?: AppAccessJob;
  /**
   * Settings moved from each base. Once saved here (shared_saved) they apply to every base; until then each base
   * keeps its own and these are what the workspace proposes.
   */
  allowed_origins: string[];
  default_roles: string[];
  anonymous_for_signed_in: boolean;
  shared_saved: boolean;
}

/** every_app: every user of the workspace; with_role: users with a role in the app; chosen: users given access */
export type AppAccess = 'every_app' | 'with_role' | 'chosen';

/** Gives every current user access to every app, then switches App access to target */
export interface AppAccessJob {
  state: 'running' | 'done' | 'failed';
  target: AppAccess;
  /** Users handled so far */
  users: number;
  error?: string;
  at?: string;
}

/** Who a stricter App access would lock out, per app */
export interface AppAccessImpact {
  value: AppAccess;
  apps: { base_id: string; title: string; lose: number }[];
  users: number;
  /** More users than were counted: the numbers are "at least" */
  partial: boolean;
  lose_all: number;
  lose_some: number;
}

export interface BaseLoginSettings {
  redirect_urls: string[];
  allowed_origins: string[];
  default_roles: string[];
  anonymous_for_signed_in: boolean;
}

export interface LoginSettings {
  workspace: WorkspaceLoginSettings;
  base: BaseLoginSettings;
}

export interface EmailTemplateUpdate {
  kind: EmailTemplateKind;
  subject: string;
  body_html: string;
  reset?: boolean;
}

export type UpdateWorkspaceLoginSettings = Partial<Omit<WorkspaceLoginSettings, 'templates' | 'access_job' | 'shared_saved'>> & {
  templates?: EmailTemplateUpdate[];
  /** With a stricter app_access: give every current user access first, then switch (in the background) */
  give_current_users_access?: boolean;
};

export type UpdateBaseLoginSettings = Partial<BaseLoginSettings>;

// ---- Screen 4 and 4b: Roles & rules ----

export type Scope = 'none' | 'own' | 'all';

export interface AppRole {
  name: string;
  description?: string;
  /** anonymous and authenticated */
  builtin: boolean;
  /** Given to every new user of the base */
  default: boolean;
  rules: number;
  /** Its users may manage the base's app users. Missing from servers without the feature */
  manage_users?: boolean;
  /** Its users may create, change and delete the base's tables and fields. Missing from servers without the feature */
  manage_base?: boolean;
}

export interface RuleTarget {
  /** Table ID, or the folder name */
  id: string;
  title: string;
  supported: boolean;
  pending: boolean;
}

export interface RuleCell {
  read: Scope;
  write: Scope;
}

export interface AppRules {
  roles: AppRole[];
  tables: RuleTarget[];
  folders: RuleTarget[];
  /** role → table ID → cell */
  cells: Record<string, Record<string, RuleCell>>;
  /** role → folder → cell */
  folder: Record<string, Record<string, RuleCell>>;
  settings: BaseLoginSettings;
}

export interface RuleChange {
  role: string;
  kind: 'table' | 'folder';
  target: string;
  read?: Scope;
  write?: Scope;
}

// ---- Screen 5: App users ----

/** pending: invited, or signed up and not verified yet; AppUser.pending_reason tells which */
export type AppUserStatus = 'active' | 'pending' | 'blocked';

export interface AppUser {
  id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  status: AppUserStatus;
  /** Only while pending; missing for users added before the login service kept it */
  pending_reason?: 'invite' | 'signup';
  email_verified: boolean;
  attributes?: Record<string, string[]>;
  created_at?: string;
  /** Roles on this base, when base_id was sent */
  roles?: string[];
  /** Whether the user may use this base's app, when base_id was sent */
  has_access?: boolean;
}

/** An app (base) of the workspace and whether the user may use it */
export interface AppUserApp {
  base_id: string;
  title: string;
  access: boolean;
  /** The user's custom roles in this app */
  roles: string[];
}

/** What a user can do in one app (base), from the rules of the roles they hold there */
export interface AppUserBaseSummary {
  base_id: string;
  title: string;
  /** App access lets them use the app */
  access: boolean;
  roles: string[];
  /** Tables they may read and write, and read only */
  read_write: number;
  read_only: number;
  /** Some of it is their own rows only */
  own: boolean;
}

export interface AppUserPage {
  items: AppUser[];
  page: number;
  page_size: number;
  has_more: boolean;
}

export interface AppUserSession {
  id: string;
  ip_address?: string;
  started_at?: string;
  last_access_at?: string;
  this_base: boolean;
}

export interface AppUserEmail {
  kind: EmailTemplateKind;
  /** queued: waiting or being retried; sent: accepted by the mail server, which is not proof of delivery */
  status: 'queued' | 'sent' | 'failed';
  at: string;
}

export interface AppUserDetail extends AppUser {
  sessions: AppUserSession[];
  /** The newest email to this user; missing when there is none or it is too old */
  last_email?: AppUserEmail;
  /** Every app of the workspace whose API is on, and the user's access to it */
  apps: AppUserApp[];
  /** The workspace's App access setting: with every_app, access doesn't limit anyone */
  app_access: AppAccess;
}

export interface AppUserQuery {
  search?: string;
  status?: AppUserStatus | '';
  page?: number;
  page_size?: number;
}

export interface CreateAppUserRequest {
  email: string;
  first_name?: string;
  last_name?: string;
  attributes?: Record<string, string[]>;
  password?: string;
  invite: boolean;
  /** One base: roles there and access to it. Left out: roles in every app, access to the apps in base_ids */
  base_id?: string;
  base_ids?: string[];
  roles: string[];
  /** The base whose address the invite opens; left out: the first with an address */
  link_base_id?: string;
}

/** Several users, all with the same roles, apps, attributes and password. At most 50 emails */
export interface CreateAppUsersRequest extends Omit<CreateAppUserRequest, 'email' | 'first_name' | 'last_name'> {
  emails: string[];
}

/** What became of one email */
export interface CreateAppUserResult {
  email: string;
  status: 'added' | 'exists' | 'failed';
  id?: string;
  code?: string;
  message?: string;
  /** Added, but the invite or welcome email could not be queued */
  email_failed?: boolean;
}

export interface CreateAppUsersResult {
  added: number;
  results: CreateAppUserResult[];
}

/** An app with a redirect address, which links in emails can open */
export interface EmailLinkApp {
  base_id: string;
  title: string;
  url: string;
  /** The user may use this app */
  access: boolean;
}

export interface UpdateAppUserRequest {
  email?: string;
  first_name?: string;
  last_name?: string;
  attributes?: Record<string, string[]>;
}

export type AppUserAction =
  | 'block'
  | 'unblock'
  | 'activate'
  | 'sign-out'
  | 'password-reset'
  | 'resend-invite'
  | 'resend-verification';

// ---- Screen 6: Test as user ----

export interface AccessRule {
  role?: string;
  table: string;
  action: 'read' | 'write';
  scope: 'all' | 'own';
}

export interface AccessTestRequest {
  /** Empty for Anonymous */
  user_id: string;
  table_id: string;
  action: 'read' | 'write';
}

export interface AccessTestResult {
  allowed: boolean;
  subject: string;
  table: string;
  action: 'read' | 'write';
  decided_by?: AccessRule;
  via_anonymous: boolean;
  /** Refused because the user may not use this app (App access), whatever the rules say */
  no_app_access?: boolean;
  would_allow: AccessRule[];
  /** Roles that hold one of these rules */
  allowed_roles?: string[];
  reason?: string;
  sample?: Record<string, unknown>[];
  sample_note?: string;
}

// ---- Screen 7: Logs & usage (sereni-log answer, passed through as it is) ----

export interface ApiLogFields {
  event?: string;
  api?: string;
  path?: string;
  method?: string;
  status?: number;
  duration_ms?: number;
  request_id?: string;
  table?: string;
  error_code?: string;
  error_message?: string;
  friendly?: string;
  suggestion?: string;
  /** Which rule was missing, for a request the rules refused. The app isn't told. */
  refusal?: string;
  record_count?: number;
  request?: Record<string, unknown>;
  response?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ApiLogEntry {
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error' | 'fatal';
  message: string;
  service: string;
  labels?: Record<string, string>;
  fields: ApiLogFields;
}

export interface ApiLogPage {
  query: string;
  count: number;
  entries: ApiLogEntry[];
  next_cursor?: string;
}

export interface ApiLogFilter {
  level?: string;
  status?: string;
  method?: string;
  table?: string;
  search?: string;
  start?: string;
  end?: string;
  limit?: number;
  cursor?: string;
}

// ---- Screen 8: Storage API ----

export interface StorageFolder {
  name: string;
  created_at: string;
  file_count: number;
  pending: boolean;
  /** Anyone can load the folder's files, without a key */
  public?: boolean;
}

export interface StorageSettings {
  enabled: boolean;
  allow_upload: boolean;
  allow_download: boolean;
  allow_delete: boolean;
  max_file_mb: number;
  allowed_types: string[];
  folders: StorageFolder[];
}

export type UpdateStorageRequest = Partial<Omit<StorageSettings, 'folders'>>;

// ---- Workspace Developer ----

/** A base of the workspace: its API and its app login */
export interface WorkspaceBase {
  base_id: string;
  title: string;
  api_on: boolean;
  /** on, off, enabling or failed */
  app_login: AppAuthState | string;
}

/** The workspace Developer: app login of the workspace and each base */
export interface WorkspaceAppAuth {
  workspace_id: string;
  workspace_title: string;
  /** The server has a login service */
  configured: boolean;
  state: AppAuthState | string;
  realm_id?: string;
  last_error?: string;
  bases: WorkspaceBase[];
}

/** Decides whether the workspace's bases show their Developer */
export interface WorkspaceAppState {
  configured: boolean;
  state: AppAuthState | string;
}

/** Names a base */
export interface RoleBase {
  base_id: string;
  title: string;
}

/** A role of the workspace's app users. missing: apps that don't have it yet; Sync adds it there */
export interface WorkspaceRole {
  name: string;
  description?: string;
  default: boolean;
  missing: RoleBase[];
}

/** The workspace's one list of roles, and the apps that hold a copy */
export interface WorkspaceRoles {
  roles: WorkspaceRole[];
  apps: RoleBase[];
  /** Apps whose roles could not be read just now */
  unreachable: RoleBase[];
}

export interface WorkspaceUserRolesRequest {
  roles: string[];
  /** Empty: every app of the workspace */
  base_ids?: string[];
}

// ---- People in records ----

/** Who created or changed a record, or a user in a user field */
export interface Person {
  /** How records store the person: a SereniBase user's ID, app_user:<id> or api_key:<id> */
  ref: string;
  id: string;
  type: 'serenibase_user' | 'app_user' | 'api_key';
  name: string;
  email?: string;
  avatar?: string;
}

/** App users who can be picked. A page can be short while has_more is true. */
export interface PeoplePage {
  items: Person[];
  has_more: boolean;
}
