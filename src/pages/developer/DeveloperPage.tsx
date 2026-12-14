// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Code2,
  LayoutDashboard,
  KeyRound,
  LogIn,
  ShieldCheck,
  Users,
  FlaskConical,
  Activity,
  FolderOpen,
  Lock,
  BookOpen,
  Layers,
  FileCode2,
  ScrollText,
} from 'lucide-react';
import { updateClientWorkspaceAndBase } from '../../service/clientService';
import { useNavigationStore } from '../../stores/navigationStore';
import { useWorkspaceAccess } from '../../hooks/useWorkspaceAccess';
import { useWorkspaces } from '../../hooks/useApi';
import { useAppAuthStatus } from '../../hooks/useDeveloper';
import { DeveloperApiError } from '../../service/developerService';
import { Loader } from '../../components/ui/Loader';
import type { AppAuthStatus, DeveloperScreen } from '../../types/developer';
import OverviewScreen from './screens/OverviewScreen';
import KeysScreen from './screens/KeysScreen';
import LoginSettingsScreen from './screens/LoginSettingsScreen';
import RulesScreen from './screens/RulesScreen';
import UsersScreen from './screens/UsersScreen';
import TestAsUserScreen from './screens/TestAsUserScreen';
import LogsScreen from './screens/LogsScreen';
import StorageScreen from './screens/StorageScreen';
import DocumentationScreen from './screens/DocumentationScreen';
import BaseApiScreen from './screens/BaseApiScreen';
import ApiDocsView from '../../components/platform/docs/ApiDocsView';
import DeveloperLogs from '../../components/platform/DeveloperLogs';

interface MenuItem {
  key: DeveloperScreen;
  label: string;
  icon: React.ElementType;
}

// Left menu, grouped as in the mockup; the screen is part of the URL
const MENU: { title: string; items: MenuItem[] }[] = [
  {
    title: 'Get started',
    items: [
      { key: 'overview', label: 'Overview', icon: LayoutDashboard },
      { key: 'api', label: 'Base API', icon: Layers },
      { key: 'keys', label: 'API keys', icon: KeyRound },
      { key: 'docs', label: 'Documentation', icon: BookOpen },
      { key: 'reference', label: 'API reference', icon: FileCode2 },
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
  {
    title: 'Monitor',
    items: [
      { key: 'logs', label: 'Logs & usage', icon: Activity },
      { key: 'requests', label: 'Request log', icon: ScrollText },
    ],
  },
  { title: 'Files', items: [{ key: 'storage', label: 'Storage API', icon: FolderOpen }] },
];

const ALL_ITEMS = MENU.flatMap((g) => g.items);

// What a screen needs before it opens. The base API (bs_ address, docs, logs, base management) works on its own;
// keys, login, rules, users, test and storage need app login, which needs SERENI-AUTH on the server.
type Needs = 'nothing' | 'base_api' | 'app_login';
const NEEDS: Record<DeveloperScreen, Needs> = {
  overview: 'nothing',
  api: 'nothing',
  docs: 'base_api',
  reference: 'base_api',
  logs: 'base_api',
  requests: 'base_api',
  keys: 'app_login',
  login: 'app_login',
  rules: 'app_login',
  users: 'app_login',
  test: 'app_login',
  storage: 'app_login',
};
const LOCK_HINT: Record<Needs, string> = {
  nothing: '',
  base_api: 'Turn on the base API first',
  app_login: 'Turn on app login on Overview first',
};
const isScreen = (value?: string): value is DeveloperScreen => ALL_ITEMS.some((i) => i.key === value);

// Developer section of a base: its API, app login and access rules. Owners and co-owners only.
// Route: /workspace/:workspaceId/base/:baseId/developer/:screen?
const DeveloperPage: React.FC = () => {
  const { workspaceId, baseId, screen: screenParam } = useParams();
  const navigate = useNavigate();

  // Outside the Layout, like Table settings: set the workspace and base for the request headers and the
  // access checks before the first request
  const [ready, setReady] = useState(false);
  useEffect(() => {
    updateClientWorkspaceAndBase(workspaceId ?? null, baseId ?? null);
    const { setWorkspace, setBase } = useNavigationStore.getState();
    setWorkspace(workspaceId ?? null);
    setBase(baseId ?? null);
    setReady(true);
  }, [workspaceId, baseId]);

  const { isLoading: workspacesLoading } = useWorkspaces();
  const { isAdmin } = useWorkspaceAccess(workspaceId);
  const allowed = workspacesLoading || isAdmin;
  const { data: status, error, isLoading } = useAppAuthStatus(ready && allowed ? baseId : undefined);

  const screen: DeveloperScreen = isScreen(screenParam) ? screenParam : 'overview';
  // App login on (SERENI-AUTH); turning it on also turns the base API on
  const appLoginOn = status?.state === 'on';
  // The base API can be on without app login, e.g. turned on before app login existed or on a server without SERENI-AUTH
  const baseApiOn = appLoginOn || !!status?.api.enabled;
  const isOpen = (s: DeveloperScreen) =>
    NEEDS[s] === 'nothing' || (NEEDS[s] === 'base_api' ? baseApiOn : appLoginOn);
  const shown: DeveloperScreen = isOpen(screen) ? screen : 'overview';
  const basePath = `/workspace/${workspaceId}/base/${baseId}`;
  const developerPath = `${basePath}/developer`;
  const goToBase = () => void navigate(basePath);

  const forbidden = (!workspacesLoading && !isAdmin) || (error instanceof DeveloperApiError && error.status === 403);

  if (!ready || (allowed && isLoading && !error)) {
    return (
      <div className="w-full h-[30vh] flex items-center justify-center">
        <Loader size={10} />
      </div>
    );
  }

  const baseTitle = status?.base_title || 'Base';
  const workspaceTitle = status?.workspace_title || 'Workspace';

  return (
    <div className="flex flex-col h-screen w-screen min-w-0 bg-card">
      {/* Header: breadcrumb, API status, back to the base */}
      <header className="flex items-center gap-3 px-4 py-3 border-b shrink-0">
        <button
          type="button"
          onClick={goToBase}
          className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center transition-colors shrink-0"
          aria-label={`Back to ${baseTitle}`}
        >
          <ArrowLeft className="text-(--text-color-tertiary) h-5 w-5" />
        </button>
        <div className="w-10 h-10 bg-(--color-bg-brand-primary) rounded-full flex items-center justify-center shrink-0">
          <Code2 className="text-green-600 h-5 w-5" />
        </div>
        <nav aria-label="Breadcrumb" className="min-w-0 flex items-center gap-1.5 text-sm text-secondary">
          <Link to={`/workspace/${workspaceId}`} className="truncate hover:text-primary">
            {workspaceTitle}
          </Link>
          <span aria-hidden>/</span>
          <Link to={basePath} className="truncate hover:text-primary">
            {baseTitle}
          </Link>
          <span aria-hidden>/</span>
          <Link to={developerPath} className="font-semibold text-primary truncate">
            Developer
          </Link>
        </nav>
        {status && !forbidden && (
          <>
            <StatusPill on={baseApiOn} label={baseApiOn ? 'API on' : 'API off'} />
            {baseApiOn && <StatusPill on={appLoginOn} label={appLoginOn ? 'App login on' : 'App login off'} />}
          </>
        )}
        <div className="ml-auto">
          <button
            type="button"
            onClick={goToBase}
            className="px-3 py-1.5 rounded-lg border text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Back to {baseTitle}
          </button>
        </div>
      </header>

      {forbidden ? (
        <NoAccess onBack={goToBase} />
      ) : (
        <div className="flex-1 min-h-0 flex">
          {/* Left menu. Locked screens show why (NEEDS). */}
          <nav className="flex flex-col w-[232px] shrink-0 border-r bg-gray-50 p-2 gap-y-3 overflow-y-auto" aria-label="Developer sections">
            {MENU.map((group) => (
              <div key={group.title} className="flex flex-col gap-y-0.5">
                <div className="px-3 pt-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{group.title}</div>
                {group.items.map(({ key, label, icon: Icon }) => {
                  const isActive = screen === key;
                  const disabled = !isOpen(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={disabled}
                      title={disabled ? LOCK_HINT[NEEDS[key]] : undefined}
                      onClick={() => navigate(`${developerPath}/${key}`)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-left transition-colors duration-200 ${
                        isActive
                          ? 'bg-card shadow-xs font-medium text-primary'
                          : disabled
                            ? 'text-gray-400 cursor-not-allowed'
                            : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      {isActive && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-green-600" />}
                      <Icon className={`w-4 h-4 shrink-0 ${disabled ? 'text-gray-300' : 'text-gray-500'}`} />
                      <span className="flex-1 truncate">{label}</span>
                      {disabled && <Lock className="w-3.5 h-3.5 text-gray-300" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Content */}
          <main className={`flex-1 min-w-0 ${shown === 'reference' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
            {error && !status ? (
              <div className="p-8 text-sm text-red-600" role="alert">
                {(error as Error).message}
              </div>
            ) : status ? (
              <ScreenFor screen={shown} baseId={baseId as string} workspaceId={workspaceId as string} status={status} />
            ) : null}
          </main>
        </div>
      )}
    </div>
  );
};

const StatusPill: React.FC<{ on: boolean; label: string }> = ({ on, label }) => (
  <span
    className={`ml-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
      on ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'
    }`}
  >
    <span className={`w-1.5 h-1.5 rounded-full ${on ? 'bg-green-500' : 'bg-gray-400'}`} />
    {label}
  </span>
);

// The content of each screen; the page shows Overview in place of a locked one
const ScreenFor: React.FC<{ screen: DeveloperScreen; baseId: string; workspaceId: string; status: AppAuthStatus }> = ({ screen, baseId, workspaceId, status }) => {
  const navigate = useNavigate();
  const props = { baseId, workspaceId, status };
  const developerPath = `/workspace/${workspaceId}/base/${baseId}/developer`;
  switch (screen) {
    case 'api':
      return <BaseApiScreen {...props} onOpenReference={() => navigate(`${developerPath}/reference`)} />;
    // The base API's own docs: every endpoint, with request and response examples
    case 'reference':
      return <ApiDocsView baseId={baseId} onBack={() => navigate(`${developerPath}/docs`)} backLabel="Back to documentation" embedded />;
    // Every request to the base API, with filters and the full request and response
    case 'requests':
      return <DeveloperLogs baseId={baseId} />;
    case 'keys':
      return <KeysScreen {...props} />;
    case 'docs':
      return <DocumentationScreen {...props} />;
    case 'login':
      return <LoginSettingsScreen {...props} />;
    case 'rules':
      return <RulesScreen {...props} />;
    case 'users':
      return <UsersScreen {...props} />;
    case 'test':
      return <TestAsUserScreen {...props} />;
    case 'logs':
      return <LogsScreen {...props} />;
    case 'storage':
      return <StorageScreen {...props} />;
    default:
      return <OverviewScreen {...props} />;
  }
};

const NoAccess: React.FC<{ onBack: () => void }> = ({ onBack }) => (
  <div className="flex-1 flex items-center justify-center p-8">
    <div className="max-w-md text-center">
      <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
        <Lock className="w-5 h-5 text-gray-500" />
      </div>
      <h2 className="text-lg font-semibold text-primary">Only owners and co-owners</h2>
      <p className="mt-1 text-sm text-secondary">
        The Developer section manages this base’s API, app login and access rules. Ask an owner of the workspace for access.
      </p>
      <button type="button" onClick={onBack} className="mt-4 px-3 py-1.5 rounded-lg border text-sm font-medium text-gray-700 hover:bg-gray-50">
        Back to the base
      </button>
    </div>
  </div>
);

export default DeveloperPage;
