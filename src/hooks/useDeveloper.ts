// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Developer section: react-query hooks over developerService. Every app-auth route answers with the full
// status, so mutations write it straight into the cache instead of refetching.

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { developerService } from '../service/developerService';
import type {
  AccessTestRequest,
  ApiLogFilter,
  AppAccess,
  AppAuthStatus,
  AppRules,
  AppUser,
  AppUserAction,
  AppUserQuery,
  CreateApiKeyRequest,
  CreateAppUserRequest,
  CreateAppUsersRequest,
  RuleChange,
  UpdateAppUserRequest,
  UpdateBaseLoginSettings,
  UpdateStorageRequest,
  UpdateWorkspaceLoginSettings,
  WorkspaceRoles,
  WorkspaceUserRolesRequest,
} from '../types/developer';

export const developerKeys = {
  appAuth: (baseId: string) => ['developer', 'app-auth', baseId] as const,
};

export const useAppAuthStatus = (baseId: string | undefined) =>
  useQuery({
    queryKey: developerKeys.appAuth(baseId ?? ''),
    queryFn: () => developerService.getAppAuth(baseId as string),
    enabled: !!baseId,
    staleTime: 15_000,
  });

const useAppAuthMutation = (baseId: string | undefined, fn: (id: string) => Promise<AppAuthStatus>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => fn(baseId as string),
    onSuccess: (status) => {
      queryClient.setQueryData(developerKeys.appAuth(baseId ?? ''), status);
    },
    onError: () => {
      // A failed turn-on records "failed" with its reason on the server: show it
      void queryClient.invalidateQueries({ queryKey: developerKeys.appAuth(baseId ?? '') });
    },
  });
};

export const useEnableAppAuth = (baseId: string | undefined) => useAppAuthMutation(baseId, developerService.enableAppAuth);
export const useDisableAppAuth = (baseId: string | undefined) => useAppAuthMutation(baseId, developerService.disableAppAuth);
export const useSyncAppAuth = (baseId: string | undefined) => useAppAuthMutation(baseId, developerService.syncAppAuth);

// ---- Screens 2 to 9 ----
// Each screen's data has its own key under ['developer', ...]; a change that moves the Overview checklist
// (keys, rules, login settings, folders) also marks the status stale.

export const devKeys = {
  keys: (baseId: string) => ['developer', 'keys', baseId] as const,
  login: (baseId: string) => ['developer', 'login', baseId] as const,
  rules: (baseId: string) => ['developer', 'rules', baseId] as const,
  users: (baseId: string) => ['developer', 'users', baseId] as const,
  user: (baseId: string, userId: string) => ['developer', 'users', baseId, 'one', userId] as const,
  logs: (baseId: string) => ['developer', 'logs', baseId] as const,
  storage: (baseId: string) => ['developer', 'storage', baseId] as const,
};

/** Keys of the workspace Developer. Users of the whole workspace share the users key, with "ws:" before the ID. */
export const wsKeys = {
  appAuth: (workspaceId: string) => ['developer', 'ws-app-auth', workspaceId] as const,
  login: (workspaceId: string) => ['developer', 'login', `ws:${workspaceId}`] as const,
  roles: (workspaceId: string) => ['developer', 'ws-roles', workspaceId] as const,
  summary: (workspaceId: string, userId: string) => ['developer', 'users', `ws:${workspaceId}`, 'summary', userId] as const,
};

/** The users key of a base, or of the whole workspace when there is no base */
const usersScope = (workspaceId: string, baseId: string) => baseId || `ws:${workspaceId}`;

/**
 * Roles, default roles and the other settings moved from each base belong to the workspace: a change to them
 * marks every base's rules, login settings and users stale, and the workspace's roles.
 */
const useWorkspaceStale = () => {
  const qc = useQueryClient();
  return () => {
    for (const part of ['rules', 'login', 'users', 'ws-roles', 'app-auth']) void qc.invalidateQueries({ queryKey: ['developer', part] });
  };
};

const useStale = (baseId: string) => {
  const qc = useQueryClient();
  return (...keys: readonly (readonly unknown[])[]) => {
    for (const key of [developerKeys.appAuth(baseId), ...keys]) void qc.invalidateQueries({ queryKey: key });
  };
};

// ---- Screen 2: API keys ----

export const useApiKeys = (baseId: string) =>
  useQuery({ queryKey: devKeys.keys(baseId), queryFn: () => developerService.listKeys(baseId), enabled: !!baseId });

export const useCreateApiKey = (baseId: string) => {
  const stale = useStale(baseId);
  return useMutation({
    mutationFn: (req: CreateApiKeyRequest) => developerService.createKey(baseId, req),
    onSuccess: () => stale(devKeys.keys(baseId)),
  });
};

export const useRevokeApiKey = (baseId: string) => {
  const stale = useStale(baseId);
  return useMutation({
    mutationFn: (keyId: string) => developerService.revokeKey(baseId, keyId),
    onSuccess: () => stale(devKeys.keys(baseId)),
  });
};

// ---- Screen 3: Login settings ----

export const useLoginSettings = (baseId: string) =>
  useQuery({
    queryKey: devKeys.login(baseId),
    queryFn: () => developerService.getLoginSettings(baseId),
    enabled: !!baseId,
    // While current users are being given access, the screen shows how far it got
    refetchInterval: (q) => (q.state.data?.workspace.access_job?.state === 'running' ? 3_000 : false),
  });

/** Who a stricter App access would lock out; null asks nothing */
export const useAppAccessImpact = (workspaceId: string, value: AppAccess | null) =>
  useQuery({
    queryKey: ['developer', 'app-access-impact', workspaceId, value],
    queryFn: () => developerService.appAccessImpact(workspaceId, value as AppAccess),
    enabled: !!workspaceId && !!value && value !== 'every_app',
    staleTime: 0,
    gcTime: 0,
  });

/** Changes App access at once; with giveCurrentUsersAccess the server first gives every current user access */
export const useChangeAppAccess = (baseId: string, workspaceId: string) => {
  const stale = useStale(baseId);
  return useMutation({
    mutationFn: ({ value, giveCurrentUsersAccess }: { value: AppAccess; giveCurrentUsersAccess: boolean }) =>
      developerService.updateWorkspaceLoginSettings(workspaceId, {
        app_access: value,
        ...(giveCurrentUsersAccess && { give_current_users_access: true }),
      }),
    onSettled: () => {
      stale(devKeys.login(baseId), wsKeys.login(workspaceId), ['developer', 'users'], wsKeys.roles(workspaceId));
    },
  });
};

/** Saves the workspace part and/or the base part; only the parts sent are saved */
export const useSaveLoginSettings = (baseId: string, workspaceId: string) => {
  const stale = useStale(baseId);
  return useMutation({
    mutationFn: async (req: { workspace?: UpdateWorkspaceLoginSettings; base?: UpdateBaseLoginSettings }) => {
      // Workspace first: it is the part the login service can refuse (password policy, profile)
      if (req.workspace) await developerService.updateWorkspaceLoginSettings(workspaceId, req.workspace);
      if (req.base) await developerService.updateBaseLoginSettings(baseId, req.base);
    },
    onSettled: () => stale(devKeys.login(baseId), devKeys.rules(baseId), wsKeys.login(workspaceId)),
  });
};

// ---- Workspace Developer ----

export const useWorkspaceAppAuth = (workspaceId: string | undefined) =>
  useQuery({
    queryKey: wsKeys.appAuth(workspaceId ?? ''),
    queryFn: () => developerService.getWorkspaceAppAuth(workspaceId as string),
    enabled: !!workspaceId,
    staleTime: 15_000,
  });

/**
 * Whether the bases of a workspace offer Developer: the workspace is turned on first. A server without the login
 * service has nothing to turn on. When the state can't be read the bases keep Developer; the server checks it anyway.
 */
export const useWorkspaceDeveloperOn = (workspaceId: string | undefined, enabled = true) => {
  const { data, isLoading, isError } = useQuery({
    queryKey: [...wsKeys.appAuth(workspaceId ?? ''), 'state'],
    queryFn: () => developerService.getWorkspaceAppState(workspaceId as string),
    enabled: enabled && !!workspaceId,
    staleTime: 60_000,
    retry: false,
  });
  return {
    on: isError || (!!data && (!data.configured || data.state === 'on')),
    /** Of app login itself; undefined while it isn't known, or on a server without the login service */
    appLogin: data?.configured ? data.state : undefined,
    isLoading,
  };
};

export const useWorkspaceLoginSettings = (workspaceId: string) =>
  useQuery({
    queryKey: wsKeys.login(workspaceId),
    queryFn: () => developerService.getWorkspaceLoginSettings(workspaceId),
    enabled: !!workspaceId,
    refetchInterval: (q) => (q.state.data?.access_job?.state === 'running' ? 3_000 : false),
  });

/** Saves workspace login settings. Sending any of the settings moved from each base saves all three for every base. */
export const useSaveWorkspaceLoginSettings = (workspaceId: string) => {
  const stale = useWorkspaceStale();
  return useMutation({
    mutationFn: (req: UpdateWorkspaceLoginSettings) => developerService.updateWorkspaceLoginSettings(workspaceId, req),
    onSettled: stale,
  });
};

export const useWorkspaceRoles = (workspaceId: string) =>
  useQuery({
    queryKey: wsKeys.roles(workspaceId),
    queryFn: () => developerService.listWorkspaceRoles(workspaceId),
    enabled: !!workspaceId,
  });

/**
 * Turns app login on or off for the workspace. Every base's Overview shows it, so all Developer data is
 * marked stale.
 */
export const useSwitchWorkspaceAppAuth = (workspaceId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) =>
      on ? developerService.enableWorkspaceAppAuth(workspaceId) : developerService.disableWorkspaceAppAuth(workspaceId),
    onSuccess: (status) => qc.setQueryData(wsKeys.appAuth(workspaceId), status),
    onSettled: () => qc.invalidateQueries({ queryKey: ['developer'] }),
  });
};

/** Create, rename and delete run in every app of the workspace */
export const useWorkspaceRoleMutations = (workspaceId: string) => {
  const qc = useQueryClient();
  const stale = useWorkspaceStale();
  const done = (roles: WorkspaceRoles) => {
    stale();
    qc.setQueryData(wsKeys.roles(workspaceId), roles);
  };
  return {
    create: useMutation({
      mutationFn: ({ name, description }: { name: string; description?: string }) =>
        developerService.createWorkspaceRole(workspaceId, name, description),
      onSuccess: done,
    }),
    update: useMutation({
      mutationFn: ({ role, name, description }: { role: string; name?: string; description?: string }) =>
        developerService.updateWorkspaceRole(workspaceId, role, { name, description }),
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: (role: string) => developerService.deleteWorkspaceRole(workspaceId, role), onSuccess: done }),
    sync: useMutation({ mutationFn: () => developerService.syncWorkspaceRoles(workspaceId), onSuccess: done }),
  };
};

/** What a user can do in each app of the workspace */
export const useUserSummary = (workspaceId: string, userId: string | null) =>
  useQuery({
    queryKey: wsKeys.summary(workspaceId, userId ?? ''),
    queryFn: () => developerService.userSummary(workspaceId, userId as string),
    enabled: !!workspaceId && !!userId,
  });

// ---- Screen 4: Roles & rules ----

export const useAppRules = (baseId: string) =>
  useQuery({ queryKey: devKeys.rules(baseId), queryFn: () => developerService.getRules(baseId), enabled: !!baseId });

export const useSaveRules = (baseId: string) => {
  const qc = useQueryClient();
  const stale = useStale(baseId);
  return useMutation({
    mutationFn: (changes: RuleChange[]) => developerService.updateRules(baseId, changes),
    onSuccess: (rules) => {
      qc.setQueryData(devKeys.rules(baseId), rules);
      stale();
    },
  });
};

export interface RoleMembers {
  /** role → its users on this base */
  byRole: Record<string, AppUser[]>;
  /** Users with no custom role on this base */
  without: AppUser[];
  /** false: there are more app users than were read, so the lists are a part */
  complete: boolean;
}

const MEMBER_PAGES = 5; // of 100 users: the server asks the login service for each user's roles

/** Who has which role. The login service can't filter users by role, so the first 500 app users are read. */
export const useRoleMembers = (workspaceId: string, baseId: string) =>
  useQuery({
    queryKey: [...devKeys.users(baseId), 'by-role'],
    queryFn: async () => {
      const out: RoleMembers = { byRole: {}, without: [], complete: false };
      for (let page = 1; page <= MEMBER_PAGES && !out.complete; page++) {
        const res = await developerService.listUsers(workspaceId, baseId, { page, page_size: 100 });
        for (const user of res.items) {
          if (!user.roles?.length) out.without.push(user);
          for (const role of user.roles ?? []) (out.byRole[role] ??= []).push(user);
        }
        out.complete = !res.has_more;
      }
      return out;
    },
    enabled: !!workspaceId && !!baseId,
    staleTime: 60_000,
  });

/** Gives a role to users who have none on this base, one after the other */
export const useGiveRole = (workspaceId: string, baseId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ role, userIds }: { role: string; userIds: string[] }) => {
      let given = 0;
      let failed = 0;
      for (const id of userIds) {
        try {
          // The list leaves roles out when they couldn't be read, and saving replaces them all: ask again first
          const { roles } = await developerService.getUser(workspaceId, baseId, id);
          if (roles?.length) continue;
          await developerService.setUserRoles(baseId, id, [role]);
          given++;
        } catch {
          failed++;
        }
      }
      return { given, failed };
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: devKeys.users(baseId) }),
  });
};

export const useRoleMutations = (baseId: string) => {
  const qc = useQueryClient();
  const stale = useStale(baseId);
  const wsStale = useWorkspaceStale();
  // Roles are the workspace's: the change reaches every base
  const done = (rules: AppRules) => {
    wsStale();
    qc.setQueryData(devKeys.rules(baseId), rules);
  };
  return {
    create: useMutation({
      mutationFn: ({ name, description }: { name: string; description?: string }) => developerService.createRole(baseId, name, description),
      onSuccess: done,
    }),
    update: useMutation({
      mutationFn: ({ role, name, description }: { role: string; name?: string; description?: string }) =>
        developerService.updateRole(baseId, role, { name, description }),
      onSuccess: done,
    }),
    /** Whether the role's users may manage the app users, or the tables and fields, of this base */
    manage: useMutation({
      mutationFn: ({ role, right, on }: { role: string; right: 'manage_users' | 'manage_base'; on: boolean }) =>
        developerService.updateRole(baseId, role, { [right]: on }),
      onSuccess: (rules: AppRules) => qc.setQueryData(devKeys.rules(baseId), rules),
    }),
    remove: useMutation({ mutationFn: (role: string) => developerService.deleteRole(baseId, role), onSuccess: done }),
    /** Default roles and "Anonymous rules also apply to signed-in users" are base login settings */
    settings: useMutation({
      mutationFn: (req: UpdateBaseLoginSettings) => developerService.updateBaseLoginSettings(baseId, req),
      onSuccess: () => stale(devKeys.rules(baseId), devKeys.login(baseId), ['developer', 'ws-roles']),
    }),
  };
};

// ---- Screen 5: App users ----

/** baseId '' lists the users of the whole workspace, with their roles in any app */
export const useAppUsers = (workspaceId: string, baseId: string, q: AppUserQuery) =>
  useQuery({
    queryKey: [...devKeys.users(usersScope(workspaceId, baseId)), q],
    queryFn: () => developerService.listUsers(workspaceId, baseId, q),
    enabled: !!workspaceId,
    placeholderData: keepPreviousData,
  });

export const useAppUser = (workspaceId: string, baseId: string, userId: string | null) =>
  useQuery({
    queryKey: devKeys.user(usersScope(workspaceId, baseId), userId ?? ''),
    queryFn: () => developerService.getUser(workspaceId, baseId, userId as string),
    enabled: !!userId,
    // An email is usually sent within seconds; one being retried can take over an hour
    refetchInterval: (q) => {
      const last = q.state.data?.last_email;
      if (last?.status !== 'queued') return false;
      return Date.now() - new Date(last.at).getTime() < 60_000 ? 3_000 : 30_000;
    },
  });

/** The apps a link in an email can open: the base's own, or those of the workspace, the user's own apps first */
export const useEmailLinks = (workspaceId: string, baseId: string, userId = '') =>
  useQuery({
    queryKey: ['developer', 'users', 'email-links', workspaceId, baseId, userId],
    queryFn: () => developerService.emailLinks(workspaceId, baseId, userId),
    enabled: !!workspaceId,
    staleTime: 30_000,
  });

export const useAppUserMutations = (workspaceId: string, baseId: string) => {
  const qc = useQueryClient();
  const scope = usersScope(workspaceId, baseId);
  // A user is the workspace's: the lists of every base and of the workspace change
  const refresh = () => void qc.invalidateQueries({ queryKey: ['developer', 'users'] });
  return {
    create: useMutation({ mutationFn: (req: CreateAppUserRequest) => developerService.createUser(workspaceId, req), onSuccess: refresh }),
    createMany: useMutation({ mutationFn: (req: CreateAppUsersRequest) => developerService.createUsers(workspaceId, req), onSettled: refresh }),
    update: useMutation({
      mutationFn: ({ id, req }: { id: string; req: UpdateAppUserRequest }) => developerService.updateUser(workspaceId, baseId, id, req),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => developerService.deleteUser(workspaceId, id), onSuccess: refresh }),
    action: useMutation({
      mutationFn: ({ id, action, linkBaseId }: { id: string; action: AppUserAction; linkBaseId?: string }) =>
        developerService.userAction(workspaceId, baseId, id, action, linkBaseId),
      onSuccess: (user) => {
        qc.setQueryData(devKeys.user(scope, user.id), user);
        refresh();
      },
    }),
    roles: useMutation({
      mutationFn: ({ id, roles }: { id: string; roles: string[] }) => developerService.setUserRoles(baseId, id, roles),
      onSuccess: (user) => {
        qc.setQueryData(devKeys.user(scope, user.id), user);
        refresh();
      },
    }),
    /** The user's roles, one list, in every app or in the apps listed */
    workspaceRoles: useMutation({
      mutationFn: ({ id, req }: { id: string; req: WorkspaceUserRolesRequest }) => developerService.setWorkspaceUserRoles(workspaceId, id, req),
      onSuccess: (user) => {
        qc.setQueryData(devKeys.user(scope, user.id), user);
        refresh();
      },
    }),
    /** The full list of bases whose app the user may use (App access) */
    apps: useMutation({
      mutationFn: ({ id, baseIds }: { id: string; baseIds: string[] }) => developerService.setUserApps(workspaceId, id, baseIds),
      onSuccess: (user) => {
        qc.setQueryData(devKeys.user(scope, user.id), user);
        refresh();
      },
    }),
  };
};

// ---- Screen 6: Test as user ----

export const useTestAccess = (baseId: string) =>
  useMutation({ mutationFn: (req: AccessTestRequest) => developerService.testAccess(baseId, req) });

// ---- Screen 7: Logs & usage ----

/** Pages of log entries, newest first; fetchNextPage follows next_cursor with the same filters */
export const useApiLogs = (baseId: string, f: ApiLogFilter) =>
  useInfiniteQuery({
    queryKey: [...devKeys.logs(baseId), 'list', f],
    queryFn: ({ pageParam }) => developerService.listLogs(baseId, { ...f, cursor: pageParam || undefined }),
    initialPageParam: '',
    getNextPageParam: (last) => last.next_cursor || undefined,
    enabled: !!baseId,
    placeholderData: keepPreviousData,
  });

/** Requests and 403s per day for the last `days` days, oldest first: one count call per day and kind */
export const useApiUsage = (baseId: string, days: number) =>
  useQuery({
    queryKey: [...devKeys.logs(baseId), 'usage', days],
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - (days - 1));
      const windows = Array.from({ length: days }, (_, i) => {
        const from = new Date(start);
        from.setDate(start.getDate() + i);
        const to = new Date(from);
        to.setDate(from.getDate() + 1);
        return { day: from, start: from.toISOString(), end: (to > new Date() ? new Date() : to).toISOString() };
      });
      return Promise.all(
        windows.map(async (win) => {
          const [requests, denied, failed] = await Promise.all([
            developerService.countLogs(baseId, { start: win.start, end: win.end }),
            developerService.countLogs(baseId, { start: win.start, end: win.end, status: '403' }),
            developerService.countLogs(baseId, { start: win.start, end: win.end, level: 'error' }),
          ]);
          return { day: win.day, requests, denied, failed };
        }),
      );
    },
    enabled: !!baseId,
    staleTime: 60_000,
  });

// ---- Screen 8: Storage API ----

export const useStorageSettings = (baseId: string) =>
  useQuery({ queryKey: devKeys.storage(baseId), queryFn: () => developerService.getStorage(baseId), enabled: !!baseId });

export const useStorageMutations = (baseId: string) => {
  const qc = useQueryClient();
  const stale = useStale(baseId);
  const done = (s: Awaited<ReturnType<typeof developerService.getStorage>>) => {
    qc.setQueryData(devKeys.storage(baseId), s);
    stale(devKeys.rules(baseId));
  };
  return {
    update: useMutation({ mutationFn: (req: UpdateStorageRequest) => developerService.updateStorage(baseId, req), onSuccess: done }),
    addFolder: useMutation({ mutationFn: (name: string) => developerService.createFolder(baseId, name), onSuccess: done }),
    setFolderPublic: useMutation({
      mutationFn: ({ name, isPublic }: { name: string; isPublic: boolean }) => developerService.updateFolder(baseId, name, isPublic),
      onSuccess: done,
    }),
    removeFolder: useMutation({
      mutationFn: ({ name, force }: { name: string; force?: boolean }) => developerService.deleteFolder(baseId, name, force),
      onSuccess: done,
    }),
  };
};
