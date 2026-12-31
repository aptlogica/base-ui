// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BookOpen, ExternalLink, FlaskConical, LayoutDashboard, LogIn, ShieldCheck, Users } from 'lucide-react';
import { updateClientWorkspaceAndBase } from '../../service/clientService';
import { useNavigationStore } from '../../stores/navigationStore';
import { useWorkspaceAccess } from '../../hooks/useWorkspaceAccess';
import { useWorkspaces } from '../../hooks/useApi';
import { useWorkspaceAppAuth } from '../../hooks/useDeveloper';
import { DeveloperApiError } from '../../service/developerService';
import { Loader } from '../../components/ui/Loader';
import type { WorkspaceAppAuth } from '../../types/developer';
import { NoAccess } from './DeveloperPage';
import { Nav, NavButton, NavGroup, PopupHeader, StatusPill, popupClass } from './shell';
import WorkspaceOverviewScreen from './screens/WorkspaceOverviewScreen';
import WorkspaceRolesScreen from './screens/WorkspaceRolesScreen';
import { BaseScoped } from './screens/BaseScoped';
import LoginSettingsScreen from './screens/LoginSettingsScreen';
import UsersScreen from './screens/UsersScreen';
import TestAsUserScreen from './screens/TestAsUserScreen';
import UserGuide from './screens/UserGuide';
import { Screen, buttonClass } from './screens/ui';
import { SDK_DOCS_PATH } from './sdkDocs/paths';

export type WorkspaceScreen = 'overview' | 'docs' | 'login' | 'rules' | 'users' | 'test';

const MENU: { title: string; items: { key: WorkspaceScreen; label: string; icon: React.ElementType }[] }[] = [
  {
    title: 'Workspace',
    items: [
      { key: 'overview', label: 'Overview', icon: LayoutDashboard },
      { key: 'docs', label: 'Documentation', icon: BookOpen },
    ],
  },
  {
    title: 'Users & access',
    items: [
      { key: 'login', label: 'Login settings', icon: LogIn },
      { key: 'rules', label: 'Roles & rules', icon: ShieldCheck },
      { key: 'users', label: 'App users', icon: Users },
      { key: 'test', label: 'Test as user', icon: FlaskConical },
    ],
  },
];

const SCREENS = MENU.flatMap((g) => g.items.map((i) => i.key));
const isScreen = (v?: string): v is WorkspaceScreen => SCREENS.includes(v as WorkspaceScreen);
/** Users & access need the workspace's app login, which Overview turns on */
const needsAppLogin = (s: WorkspaceScreen) => s !== 'overview' && s !== 'docs';

// Developer section of the workspace: the settings, roles and app users every base shares, and each base's
// status. Owners and co-owners only. A popup over the page it was opened from, like a base's Developer.
// Route: /workspace/:workspaceId/developer/:screen?
const WorkspaceDeveloperPage: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { workspaceId, screen: screenParam } = useParams();
  const navigate = useNavigate();
  const popupRef = useRef<HTMLDivElement>(null);

  // Requests carry the selected workspace: make it this one, and give the page behind its own back on close.
  // Base routes send the base from their address (developerService), so no base is selected here.
  const selectedWorkspaceId = useNavigationStore((s) => s.selectedWorkspaceId);
  const pageSelection = useRef<{ workspace: string | null; base: string | null } | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const store = useNavigationStore.getState();
    if (store.selectedWorkspaceId !== workspaceId) {
      pageSelection.current ??= { workspace: store.selectedWorkspaceId, base: store.selectedBaseId };
      store.setWorkspace(workspaceId ?? null);
    }
    updateClientWorkspaceAndBase(workspaceId ?? null, useNavigationStore.getState().selectedBaseId);
    setReady(true);
  }, [workspaceId, selectedWorkspaceId]);
  useEffect(
    () => () => {
      const previous = pageSelection.current;
      if (!previous) return;
      const { setWorkspace, setBase } = useNavigationStore.getState();
      setWorkspace(previous.workspace);
      setBase(previous.base);
      updateClientWorkspaceAndBase(previous.workspace, previous.base);
    },
    [],
  );

  useEffect(() => popupRef.current?.focus(), []);

  // Escape closes the popup, unless a dialog or menu inside it is open or a field has the focus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (popupRef.current?.querySelector('[role="dialog"], [role="menu"], .bg-modal-backdrop')) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const { isLoading: workspacesLoading } = useWorkspaces();
  const { isAdmin } = useWorkspaceAccess(workspaceId);
  const allowed = workspacesLoading || isAdmin;
  const { data: status, error, isLoading } = useWorkspaceAppAuth(ready && allowed ? workspaceId : undefined);

  const screen: WorkspaceScreen = isScreen(screenParam) ? screenParam : 'overview';
  const appLoginOn = status?.state === 'on';
  const isOpen = (s: WorkspaceScreen) => !needsAppLogin(s) || appLoginOn;
  const shown: WorkspaceScreen = isOpen(screen) ? screen : 'overview';
  const path = `/workspace/${workspaceId}/developer`;
  const forbidden = (!workspacesLoading && !isAdmin) || (error instanceof DeveloperApiError && error.status === 403);
  const loading = !ready || (allowed && isLoading && !error);

  return (
    <div className="bg-modal-backdrop z-1000!">
      <div
        ref={popupRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="developer-title"
        tabIndex={-1}
        className={popupClass}
      >
        <PopupHeader
          title={`Developer${status?.workspace_title ? ` · ${status.workspace_title} workspace` : ''}`}
          subtitle="Shared by every base of the workspace"
          onClose={forbidden && !loading ? undefined : onClose}
        >
          {status && !forbidden && (
            <>
              <StatusPill on={appLoginOn} label={appLoginOn ? 'App login on' : 'App login off'} />
              <StatusPill on={false} label="Workspace level" dot={false} />
            </>
          )}
        </PopupHeader>

        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader size={10} />
          </div>
        ) : forbidden ? (
          <NoAccess workspace />
        ) : (
          <div className="flex-1 min-h-0 flex">
            <Nav>
              {MENU.map((group) => (
                <NavGroup key={group.title} title={group.title}>
                  {group.items.map(({ key, label, icon }) => (
                    <NavButton
                      key={key}
                      active={screen === key}
                      disabled={!isOpen(key)}
                      title={isOpen(key) ? undefined : 'Turn on app login in a base first'}
                      onClick={() => navigate(`${path}/${key}`)}
                      icon={icon}
                      label={label}
                    />
                  ))}
                </NavGroup>
              ))}
              {status && status.bases.length > 0 && (
                <NavGroup title="Bases">
                  {status.bases.map((b) => {
                    const on = b.app_login === 'on';
                    return (
                      <NavButton
                        key={b.base_id}
                        onClick={() => navigate(`/workspace/${workspaceId}/base/${b.base_id}/developer`)}
                        icon={
                          <span
                            aria-label={on ? 'App login on' : b.api_on ? 'API on' : 'API off'}
                            className={`w-2 h-2 mx-1 shrink-0 rounded-full ${on ? 'bg-green-500' : 'bg-gray-400'}`}
                          />
                        }
                        label={b.title}
                      />
                    );
                  })}
                </NavGroup>
              )}
            </Nav>

            <main className="flex-[999_1_420px] min-w-0 overflow-y-auto">
              {error && !status ? (
                <div className="px-6 py-8 text-sm text-red-600" role="alert">
                  {(error as Error).message}
                </div>
              ) : status ? (
                <ScreenFor screen={shown} workspaceId={workspaceId as string} status={status} />
              ) : null}
            </main>
          </div>
        )}
      </div>
    </div>
  );
};

const ScreenFor: React.FC<{ screen: WorkspaceScreen; workspaceId: string; status: WorkspaceAppAuth }> = ({ screen, workspaceId, status }) => {
  const navigate = useNavigate();
  const title = status.workspace_title;
  switch (screen) {
    case 'docs':
      return (
        <Screen
          title="Documentation"
          intro={`How to use the Developer section. Each base’s API reference is in that base’s Developer.`}
          actions={
            <a href={SDK_DOCS_PATH} target="_blank" rel="noreferrer" className={buttonClass()}>
              <ExternalLink className="w-4 h-4" /> SDK documentation
            </a>
          }
        >
          <UserGuide
            appLoginOn={status.state === 'on'}
            height={720}
            onOpen={(s) => {
              if (isScreen(s)) navigate(`/workspace/${workspaceId}/developer/${s}`);
              else {
                // A screen of one base (keys, logs, storage, ...): the first base whose API is on
                const base = status.bases.find((b) => b.api_on) ?? status.bases[0];
                if (base) navigate(`/workspace/${workspaceId}/base/${base.base_id}/developer/${s}`);
              }
            }}
          />
        </Screen>
      );
    case 'login':
      return <LoginSettingsScreen baseId="" workspaceId={workspaceId} workspaceTitle={title} />;
    case 'rules':
      return <WorkspaceRolesScreen workspaceId={workspaceId} status={status} />;
    case 'users':
      return <UsersScreen baseId="" workspaceId={workspaceId} workspaceTitle={title} />;
    case 'test':
      return (
        <BaseScoped workspaceId={workspaceId} bases={status.bases}>
          {(baseId, base) => <TestAsUserScreen baseId={baseId} workspaceId={workspaceId} status={base} />}
        </BaseScoped>
      );
    default:
      return <WorkspaceOverviewScreen workspaceId={workspaceId} status={status} />;
  }
};

export default WorkspaceDeveloperPage;
