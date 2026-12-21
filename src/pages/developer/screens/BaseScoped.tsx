// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Database } from 'lucide-react';
import { useAppAuthStatus } from '../../../hooks/useDeveloper';
import type { AppAuthStatus, WorkspaceBase } from '../../../types/developer';
import { Empty, ErrorNote, Loading, linkClass, selectClass } from './ui';

// A screen of one base inside the workspace Developer (rules, test as user): a base picker above it. The base is
// ?base= in the address, so a link can open it; without one, the first base with app login on.
export const BaseScoped: React.FC<{
  workspaceId: string;
  bases: WorkspaceBase[];
  children: (baseId: string, status: AppAuthStatus) => React.ReactNode;
}> = ({ workspaceId, bases, children }) => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const usable = bases.filter((b) => b.app_login === 'on');
  const asked = params.get('base');
  const baseId = usable.some((b) => b.base_id === asked) ? (asked as string) : (usable[0]?.base_id ?? '');
  const { data: status, error, isLoading, refetch } = useAppAuthStatus(baseId || undefined);

  if (!usable.length)
    return (
      <div className="px-6 lg:px-10 pt-8">
        <Empty icon={<Database className="w-5 h-5" />} title="No base has app login on">
          Turn on app login in a base’s Overview first.
        </Empty>
      </div>
    );

  const pick = (id: string) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.set('base', id);
        return next;
      },
      { replace: true },
    );

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-3 px-6 lg:px-10 pt-6">
        <label htmlFor="scoped-base" className="text-sm font-medium text-primary">
          Base
        </label>
        <select id="scoped-base" className={`${selectClass} w-64!`} value={baseId} onChange={(e) => pick(e.target.value)}>
          {usable.map((b) => (
            <option key={b.base_id} value={b.base_id}>
              {b.title}
            </option>
          ))}
        </select>
        <button type="button" className={`${linkClass} inline-flex items-center gap-1`} onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer`)}>
          Open this base’s Developer <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
      {error && (
        <div className="px-6 lg:px-10 pt-4">
          <ErrorNote error={error} onRetry={() => void refetch()} />
        </div>
      )}
      {isLoading || !status ? !error && <Loading /> : <React.Fragment key={baseId}>{children(baseId, status)}</React.Fragment>}
    </div>
  );
};
