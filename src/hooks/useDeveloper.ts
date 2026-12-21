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
  RuleChange,
  UpdateAppUserRequest,
  UpdateBaseLoginSettings,
  UpdateStorageRequest,
  UpdateWorkspaceLoginSettings,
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
    onSettled: () => stale(devKeys.login(baseId), devKeys.users(baseId)),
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
    onSettled: () => stale(devKeys.login(baseId), devKeys.rules(baseId)),
  });
};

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
  const done = (rules: AppRules) => {
    qc.setQueryData(devKeys.rules(baseId), rules);
    stale(devKeys.login(baseId), devKeys.users(baseId));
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
    remove: useMutation({ mutationFn: (role: string) => developerService.deleteRole(baseId, role), onSuccess: done }),
    /** Default roles and "Anonymous rules also apply to signed-in users" are base login settings */
    settings: useMutation({
      mutationFn: (req: UpdateBaseLoginSettings) => developerService.updateBaseLoginSettings(baseId, req),
      onSuccess: () => stale(devKeys.rules(baseId), devKeys.login(baseId)),
    }),
  };
};

// ---- Screen 5: App users ----

export const useAppUsers = (workspaceId: string, baseId: string, q: AppUserQuery) =>
  useQuery({
    queryKey: [...devKeys.users(baseId), q],
    queryFn: () => developerService.listUsers(workspaceId, baseId, q),
    enabled: !!workspaceId && !!baseId,
    placeholderData: keepPreviousData,
  });

export const useAppUser = (workspaceId: string, baseId: string, userId: string | null) =>
  useQuery({
    queryKey: devKeys.user(baseId, userId ?? ''),
    queryFn: () => developerService.getUser(workspaceId, baseId, userId as string),
    enabled: !!userId,
    // An email is usually sent within seconds; one being retried can take over an hour
    refetchInterval: (q) => {
      const last = q.state.data?.last_email;
      if (last?.status !== 'queued') return false;
      return Date.now() - new Date(last.at).getTime() < 60_000 ? 3_000 : 30_000;
    },
  });

export const useAppUserMutations = (workspaceId: string, baseId: string) => {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: devKeys.users(baseId) });
  return {
    create: useMutation({ mutationFn: (req: CreateAppUserRequest) => developerService.createUser(workspaceId, req), onSuccess: refresh }),
    update: useMutation({
      mutationFn: ({ id, req }: { id: string; req: UpdateAppUserRequest }) => developerService.updateUser(workspaceId, baseId, id, req),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => developerService.deleteUser(workspaceId, id), onSuccess: refresh }),
    action: useMutation({
      mutationFn: ({ id, action }: { id: string; action: AppUserAction }) => developerService.userAction(workspaceId, baseId, id, action),
      onSuccess: (user) => {
        qc.setQueryData(devKeys.user(baseId, user.id), user);
        refresh();
      },
    }),
    roles: useMutation({
      mutationFn: ({ id, roles }: { id: string; roles: string[] }) => developerService.setUserRoles(baseId, id, roles),
      onSuccess: (user) => {
        qc.setQueryData(devKeys.user(baseId, user.id), user);
        refresh();
      },
    }),
    /** The full list of bases whose app the user may use (App access) */
    apps: useMutation({
      mutationFn: ({ id, baseIds }: { id: string; baseIds: string[] }) => developerService.setUserApps(workspaceId, id, baseIds),
      onSuccess: (user) => {
        qc.setQueryData(devKeys.user(baseId, user.id), user);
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
    removeFolder: useMutation({
      mutationFn: ({ name, force }: { name: string; force?: boolean }) => developerService.deleteFolder(baseId, name, force),
      onSuccess: done,
    }),
  };
};
