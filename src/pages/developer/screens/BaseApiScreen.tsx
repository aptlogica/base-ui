// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { FileCode2 } from 'lucide-react';
import { useWorkspaceAccess } from '../../../hooks/useWorkspaceAccess';
import { useBaseApi } from '../../../components/platform/useBaseApi';
import { EnabledApi } from '../../../components/platform/DeveloperOverview';
import type { AppAuthStatus } from '../../../types/developer';
import { Button, ErrorNote, Loading, Screen } from './ui';

interface Props {
  baseId: string;
  workspaceId?: string;
  status: AppAuthStatus;
  onOpenReference: () => void;
}

// Developer › Base API: the base's API address and ID, its live docs, and the Base management API switch
// (creating tables, columns and constraints through the API). Turning the API on from Overview turns the
// base API on too, so this screen normally shows the enabled state.
const BaseApiScreen: React.FC<Props> = ({ baseId, workspaceId, status, onOpenReference }) => {
  const { isAdmin } = useWorkspaceAccess(workspaceId);
  const { data: api, isLoading, error, refetch } = useBaseApi(baseId);

  return (
    <Screen
      wide
      title="Base API"
      intro={`The API address of ${status.base_title} and what the API may change.`}
      actions={
        <Button icon={<FileCode2 className="w-4 h-4" />} onClick={onOpenReference}>
          API reference
        </Button>
      }
    >
      {isLoading && <Loading />}
      {!isLoading && (error || !api) && <ErrorNote error={error ?? new Error('Could not load the API status for this base.')} onRetry={() => void refetch()} />}
      {api?.enabled && (
        <EnabledApi status={api} baseId={baseId} baseName={status.base_title} canChange={isAdmin} onOpenDocs={onOpenReference} padded={false} />
      )}
      {/* Only when the base API was turned off outside the Developer section: Overview turns it on again */}
      {api && !api.enabled && (
        <p className="rounded-xl border bg-gray-50 px-4 py-3 text-sm text-secondary">
          The base API is off. Turn it on from Overview.
        </p>
      )}
    </Screen>
  );
};

export default BaseApiScreen;
