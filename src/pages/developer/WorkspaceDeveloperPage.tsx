// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BookOpen, Code2, ExternalLink, FlaskConical, LayoutDashboard, Lock, LogIn, ShieldCheck, Users, X } from 'lucide-react';
import { updateClientWorkspaceAndBase } from '../../service/clientService';
import { useNavigationStore } from '../../stores/navigationStore';
import { useWorkspaceAccess } from '../../hooks/useWorkspaceAccess';
import { useWorkspaces } from '../../hooks/useApi';
import { useWorkspaceAppAuth } from '../../hooks/useDeveloper';
import { DeveloperApiError } from '../../service/developerService';
import { Loader } from '../../components/ui/Loader';
import type { WorkspaceAppAuth } from '../../types/developer';
import { NoAccess, StatusPill } from './DeveloperPage';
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
        className="relative flex flex-col w-full max-w-[1600px] h-[94vh] min-w-0 bg-card border rounded-xl shadow-2xl overflow-hidden outline-none"
      >
        <header className="flex items-center gap-3.5 px-6 py-4 border-b shrink-0">
          <div className="w-10 h-10 bg-(--color-bg-brand-primary) rounded-full flex items-center justify-center shrink-0">
            <Code2 className="text-green-600 h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 id="developer-title" className="text-[15px] font-semibold text-primary truncate">
              Developer{status?.workspace_title ? ` · ${status.workspace_title} workspace` : ''}
            </h1>
            <p className="text-sm text-secondary truncate">Shared by every base of the workspace</p>
          </div>
          {status && !forbidden && (
            <div className="ml-2 flex items-center gap-2">
              <StatusPill on={appLoginOn} label={appLoginOn ? 'App login on' : 'App login off'} />
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-200">Workspace level</span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ml-auto w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="text-(--text-color-tertiary) h-5 w-5" />
          </button>
        </header>

        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader size={10} />
          </div>
        ) : forbidden ? (
          <NoAccess workspace onClose={onClose} />
        ) : (
          <div className="flex-1 min-h-0 flex">
            <nav className="flex flex-col w-[15.5rem] shrink-0 border-r bg-gray-50 px-3 py-4 gap-y-4 overflow-y-auto" aria-label="Developer sections">
              {MENU.map((group) => (
                <div key={group.title} className="flex flex-col gap-y-0.5">
                  <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{group.title}</div>
                  {group.items.map(({ key, label, icon: Icon }) => (
                    <NavButton
                      key={key}
                      active={screen === key}
                      disabled={!isOpen(key)}
                      title={isOpen(key) ? undefined : 'Turn on app login in a base first'}
                      onClick={() => navigate(`${path}/${key}`)}
                      icon={<Icon className={`w-4 h-4 shrink-0 ${isOpen(key) ? 'text-gray-500' : 'text-gray-300'}`} />}
                      label={label}
                    />
                  ))}
                </div>
              ))}
              {status && status.bases.length > 0 && (
                <div className="flex flex-col gap-y-0.5">
                  <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Bases</div>
                  {status.bases.map((b) => {
                    const on = b.app_login === 'on';
                    return (
                      <NavButton
                        key={b.base_id}
                        onClick={() => navigate(`/workspace/${workspaceId}/base/${b.base_id}/developer`)}
                        icon={
                          <span
                            aria-label={on ? 'App login on' : b.api_on ? 'API on' : 'API off'}
                            className={`w-2 h-2 mx-1 shrink-0 rounded-full ${on ? 'bg-green-500' : 'bg-gray-300'}`}
                          />
                        }
                        label={b.title}
                      />
                    );
                  })}
                </div>
              )}
            </nav>

            <main className="flex-1 min-w-0 overflow-y-auto">
              {error && !status ? (
                <div className="px-10 py-8 text-sm text-red-600" role="alert">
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

const NavButton: React.FC<{ active?: boolean; disabled?: boolean; title?: string; icon: React.ReactNode; label: string; onClick: () => void }> = ({
  active,
  disabled,
  title,
  icon,
  label,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled}
    title={title}
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    className={`relative w-full flex items-center gap-2.5 px-3 py-[0.5625rem] rounded-xl text-sm text-left transition-colors duration-200 ${
      active ? 'bg-card shadow-xs font-medium text-primary' : disabled ? 'text-gray-500 cursor-not-allowed' : 'text-gray-700 hover:bg-gray-100'
    }`}
  >
    {active && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-green-600" />}
    {icon}
    <span className="flex-1 truncate">{label}</span>
    {disabled && <Lock className="w-3.5 h-3.5 text-gray-400" />}
  </button>
);

const ScreenFor: React.FC<{ screen: WorkspaceScreen; workspaceId: string; status: WorkspaceAppAuth }> = ({ screen, workspaceId, status }) => {
  const navigate = useNavigate();
  const title = status.workspace_title;
  switch (screen) {
    case 'docs':
      return (
        <Screen
          title="Documentation"
          intro={`How to use the Developer section. Each base's API reference is in that base's Developer.`}
          actions={
            <a href={SDK_DOCS_PATH} target="_blank" rel="noreferrer" className={buttonClass()}>
              SDK documentation <ExternalLink className="w-4 h-4" />
            </a>
          }
        >
          <UserGuide
            appLoginOn={status.state === 'on'}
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
