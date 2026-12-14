// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { FileCode2 } from 'lucide-react';
import { useWorkspaceAccess } from '../../../hooks/useWorkspaceAccess';
import { developerKeys } from '../../../hooks/useDeveloper';
import { useBaseApi } from '../../../components/platform/useBaseApi';
import DeveloperOverview, { EnabledApi } from '../../../components/platform/DeveloperOverview';
import type { AppAuthStatus } from '../../../types/developer';
import { Button, ErrorNote, Loading, Screen } from './ui';

interface Props {
  baseId: string;
  workspaceId?: string;
  status: AppAuthStatus;
  onOpenReference: () => void;
}

// Developer › Base API: the base's API address and ID, its live docs, and the Base management API switch
// (creating tables, columns and constraints through the API). Open even when app login is off: the base API
// works without SERENI-AUTH, so it can be turned on here too.
const BaseApiScreen: React.FC<Props> = ({ baseId, workspaceId, status, onOpenReference }) => {
  const { isAdmin } = useWorkspaceAccess(workspaceId);
  const { data: api, isLoading, error, refetch } = useBaseApi(baseId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Turned on here: refresh the Developer status, so the menu unlocks the base API screens
  useEffect(() => {
    if (api?.enabled && !status.api.enabled) {
      void queryClient.invalidateQueries({ queryKey: developerKeys.appAuth(baseId) });
    }
  }, [api?.enabled, status.api.enabled, baseId, queryClient]);

  return (
    <Screen
      wide
      title="Base API"
      intro={`The API address of ${status.base_title} and what the API may change.`}
      actions={
        api?.enabled ? (
          <Button icon={<FileCode2 className="w-4 h-4" />} onClick={onOpenReference}>
            API reference
          </Button>
        ) : undefined
      }
    >
      {isLoading && <Loading />}
      {!isLoading && (error || !api) && <ErrorNote error={error ?? new Error('Could not load the API status for this base.')} onRetry={() => void refetch()} />}
      {api?.enabled && (
        <EnabledApi status={api} baseId={baseId} baseName={status.base_title} canChange={isAdmin} onOpenDocs={onOpenReference} padded={false} />
      )}
      {/* Base API off: turn on the base API alone (no app login needed) */}
      {api && !api.enabled && (
        <div className="h-[600px] -mx-6">
          <DeveloperOverview
            baseId={baseId}
            baseName={status.base_title}
            canEnable={isAdmin}
            onCancel={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer`)}
          />
        </div>
      )}
    </Screen>
  );
};

export default BaseApiScreen;
