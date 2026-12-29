// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createDocsLinkService,
  enableBaseApiService,
  getApiOrigin,
  getBaseApiService,
  getDocsLinkService,
  setDocsPrivateService,
  updateBaseApiSettingsService,
  type BaseApiFeature,
  type DocsLink,
} from '../../service/clientService';
import { liveDocsUrls } from './liveDocsUrls';

export const baseApiQueryKey = (baseId: string) => ['base', baseId, 'api'];

// Whether the base API is on, and its public ID and base path once it has been turned on
export const useBaseApi = (baseId: string | null | undefined) =>
  useQuery({
    queryKey: baseApiQueryKey(baseId || ''),
    queryFn: () => getBaseApiService(baseId as string),
    enabled: !!baseId,
    select: (res) => res?.data,
  });

const docsLinkKey = (baseId: string) => ['base', baseId, 'docs-link'];

const signedUrls = (link: DocsLink) => {
  const origin = getApiOrigin();
  return { swagger: origin + link.docs, redoc: origin + link.redoc, spec: origin + link.openapi, postman: origin + link.postman };
};

// The addresses of the base's docs. Private docs open only with a signed link, which works for an hour, so a new one
// is fetched before that. Someone who may not have one gets the plain addresses, which say the docs are private.
export const useDocsUrls = (baseId: string | null | undefined, baseUrl: string) => {
  const { data: api } = useBaseApi(baseId);
  const isPrivate = !!api?.enabled && !!api.settings?.docs?.private;
  const link = useQuery({
    queryKey: docsLinkKey(baseId || ''),
    queryFn: () => getDocsLinkService(baseId as string),
    enabled: !!baseId && isPrivate,
    staleTime: 30 * 60_000,
    refetchInterval: 45 * 60_000,
    retry: false,
  });
  const signed = isPrivate ? link.data?.data : undefined;
  return { isPrivate, ready: !isPrivate || !link.isLoading, urls: signed ? signedUrls(signed) : liveDocsUrls(baseUrl) };
};

// Makes the docs private, or public for everyone with the address
export const useSetDocsPrivate = (baseId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (isPrivate: boolean) => setDocsPrivateService(baseId, isPrivate),
    onSuccess: (res) => queryClient.setQueryData(baseApiQueryKey(baseId), res),
  });
};

// A link to the docs for someone without an account
export const useCreateDocsLink = (baseId: string) =>
  useMutation({
    mutationFn: async (days: number) => {
      const link = (await createDocsLinkService(baseId, days)).data;
      if (!link) throw new Error('The server sent no link.');
      return { ...signedUrls(link), expiresAt: link.expires_at };
    },
  });

// Turns the base API on; the response is the new status, so it replaces the cached one
export const useEnableBaseApi = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (baseId: string) => enableBaseApiService(baseId),
    onSuccess: (res, baseId) => {
      queryClient.setQueryData(baseApiQueryKey(baseId), res);
      // refresh base lists so the card's API badge updates
      void queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    },
  });
};

// Turns base management (the schema write APIs) or user management (/users) on or off; the response is the new status
export const useUpdateBaseApiSettings = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ baseId, feature, enabled }: { baseId: string; feature: BaseApiFeature; enabled: boolean }) =>
      updateBaseApiSettingsService(baseId, { [feature]: { enabled } }),
    onSuccess: (res, { baseId }) => {
      queryClient.setQueryData(baseApiQueryKey(baseId), res);
    },
  });
};
