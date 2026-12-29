// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Code2,
  LayoutDashboard,
  KeyRound,
  Activity,
  FolderOpen,
  Lock,
  BookOpen,
  FileCode2,
  ScrollText,
  X,
} from 'lucide-react';
import { updateClientWorkspaceAndBase, type BaseApiStatus } from '../../service/clientService';
import { useNavigationStore } from '../../stores/navigationStore';
import { useWorkspaceAccess } from '../../hooks/useWorkspaceAccess';
import { useWorkspaces } from '../../hooks/useApi';
import { useAppAuthStatus, useWorkspaceDeveloperOn } from '../../hooks/useDeveloper';
import { DeveloperApiError } from '../../service/developerService';
import { useBaseApi } from '../../components/platform/useBaseApi';
import { Loader } from '../../components/ui/Loader';
import type { AppAuthStatus, DeveloperScreen } from '../../types/developer';
import ApiStatusScreen from './screens/ApiStatusScreen';
import OverviewScreen from './screens/OverviewScreen';
import KeysScreen from './screens/KeysScreen';
import LogsScreen from './screens/LogsScreen';
import StorageScreen from './screens/StorageScreen';
import DocumentationScreen from './screens/DocumentationScreen';
import { Button } from './screens/ui';
import DownloadDocsButton from './DownloadDocsButton';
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
      { key: 'keys', label: 'API keys', icon: KeyRound },
      { key: 'docs', label: 'Documentation', icon: BookOpen },
      { key: 'reference', label: 'API reference', icon: FileCode2 },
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

// Workspace maintainers only watch the API: its status and its logs. Everything else is for owners and co-owners,
// here and on the server.
const VIEW_ONLY_MENU: typeof MENU = [
  { title: 'Get started', items: [{ key: 'overview', label: 'API status', icon: LayoutDashboard }] },
  ...MENU.filter((g) => g.title === 'Monitor'),
];

// What a screen needs before it opens. The base API (bs_ address, keys, docs, logs; shown and turned on in Overview) works on its own;
// login, rules, users, test and storage need app login, which needs SERENI-AUTH on the server.
type Needs = 'nothing' | 'base_api' | 'app_login';
const NEEDS: Record<DeveloperScreen, Needs> = {
  overview: 'nothing',
  docs: 'base_api',
  reference: 'base_api',
  logs: 'base_api',
  requests: 'base_api',
  keys: 'base_api',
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

// Users & access belong to the workspace's Developer: one login, one list of roles and one set of app users for
// every base. Links to the base's old screens open the workspace's, with this base picked where it matters.
const movedToWorkspace = (screen: string | undefined, workspaceId: string, baseId: string, params: URLSearchParams): string | null => {
  const ws = `/workspace/${workspaceId}/developer`;
  const base = encodeURIComponent(baseId);
  switch (screen) {
    case 'login':
      return `${ws}/login`;
    case 'rules':
      return `${ws}/rules?tab=rules&base=${base}${params.get('tab') === 'folder' ? '&kind=folder' : ''}`;
    case 'users':
      return `${ws}/users`;
    case 'test':
      return `${ws}/test?base=${base}`;
    default:
      return null;
  }
};

// Developer section of a base: its API, app login and access rules. Owners and co-owners manage it; workspace
// maintainers get a view-only version (VIEW_ONLY_MENU).
// A large popup over the page it was opened from (useDeveloperPopup).
// Route: /workspace/:workspaceId/base/:baseId/developer/:screen?
const DeveloperPage: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { workspaceId, baseId, screen: screenParam } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const popupRef = useRef<HTMLDivElement>(null);

  // The request headers and access checks read the selected workspace and base, so they must be this base's
  // before the first request. The page behind can select its own while the popup is open (the home page
  // clears the base when it loads): take the selection back, and return the page's own on close.
  const selectedWorkspaceId = useNavigationStore((s) => s.selectedWorkspaceId);
  const selectedBaseId = useNavigationStore((s) => s.selectedBaseId);
  const pageSelection = useRef<{ workspace: string | null; base: string | null } | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const store = useNavigationStore.getState();
    if (store.selectedWorkspaceId !== workspaceId || store.selectedBaseId !== baseId) {
      pageSelection.current = { workspace: store.selectedWorkspaceId, base: store.selectedBaseId };
      store.setWorkspace(workspaceId ?? null);
      store.setBase(baseId ?? null);
    }
    updateClientWorkspaceAndBase(workspaceId ?? null, baseId ?? null);
    setReady(true);
  }, [workspaceId, baseId, selectedWorkspaceId, selectedBaseId]);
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
    // Capture: runs before an inner dialog's own Escape handler removes that dialog
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const { isLoading: workspacesLoading } = useWorkspaces();
  const { isAdmin, isFullAccess: viewOnly, currentWorkspace } = useWorkspaceAccess(workspaceId);
  const allowed = isAdmin || (workspacesLoading && !viewOnly);
  const appAuth = useAppAuthStatus(ready && allowed ? baseId : undefined);
  // The app login status is for owners and co-owners; maintainers read the base API's own status
  const baseApi = useBaseApi(ready && viewOnly ? baseId : undefined);
  const status = viewOnly ? undefined : appAuth.data;
  const { error, isLoading } = viewOnly ? baseApi : appAuth;

  const menu = viewOnly ? VIEW_ONLY_MENU : MENU;
  const inMenu = (s: DeveloperScreen) => menu.some((g) => g.items.some((i) => i.key === s));
  const screen: DeveloperScreen = isScreen(screenParam) && inMenu(screenParam) ? screenParam : 'overview';
  // App login on (SERENI-AUTH); turning it on also turns the base API on
  const appLoginOn = status?.state === 'on';
  // The base API can be on without app login, e.g. turned on before app login existed or on a server without SERENI-AUTH
  const baseApiOn = appLoginOn || !!(viewOnly ? baseApi.data?.enabled : status?.api.enabled);
  const isOpen = (s: DeveloperScreen) =>
    NEEDS[s] === 'nothing' || (NEEDS[s] === 'base_api' ? baseApiOn : appLoginOn);
  const shown: DeveloperScreen = isOpen(screen) ? screen : 'overview';
  const developerPath = `/workspace/${workspaceId}/base/${baseId}/developer`;

  const baseTitle: string | undefined = status?.base_title ?? currentWorkspace?.bases?.find((b: { id: string }) => b.id === baseId)?.title;

  const forbidden = (!workspacesLoading && !isAdmin && !viewOnly) || (error instanceof DeveloperApiError && error.status === 403);

  // The workspace is turned on first; its bases have no Developer until then
  const workspaceDeveloper = useWorkspaceDeveloperOn(workspaceId, ready && (isAdmin || viewOnly));
  const workspaceOff = !forbidden && (isAdmin || viewOnly) && !workspaceDeveloper.isLoading && !workspaceDeveloper.on;

  const loading = !ready || ((allowed || viewOnly) && ((isLoading && !error) || workspaceDeveloper.isLoading));

  const moved = movedToWorkspace(screenParam, workspaceId as string, baseId as string, params);
  if (moved) return <Navigate to={moved} replace />;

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
        {/* Header: base name, API status, close */}
        <header className="flex items-center gap-3.5 px-6 py-4 border-b shrink-0">
          <div className="w-10 h-10 bg-(--color-bg-brand-primary) rounded-full flex items-center justify-center shrink-0">
            <Code2 className="text-green-600 h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 id="developer-title" className="text-[15px] font-semibold text-primary truncate">Developer</h1>
            {baseTitle && <p className="text-sm text-secondary truncate">{baseTitle}</p>}
          </div>
          {viewOnly && baseApi.data && !forbidden && (
            <div className="ml-2 flex items-center gap-2">
              <StatusPill on={baseApiOn} label={baseApiOn ? 'API on' : 'API off'} />
              <StatusPill on={false} label="View only" />
            </div>
          )}
          {status && !forbidden && (
            <div className="ml-2 flex items-center gap-2">
              <StatusPill on={baseApiOn} label={baseApiOn ? 'API on' : 'API off'} />
              {baseApiOn && <StatusPill on={appLoginOn} label={appLoginOn ? 'App login on' : 'App login off'} />}
            </div>
          )}
          {status && !forbidden && (
            <Button className="ml-auto" icon={<Building2 className="w-4 h-4" />} onClick={() => navigate(`/workspace/${workspaceId}/developer`)}>
              Workspace settings
            </Button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`${status && !forbidden ? '' : 'ml-auto '}w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center transition-colors shrink-0`}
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
          <NoAccess onClose={onClose} />
        ) : workspaceOff ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <Building2 className="w-8 h-8 text-gray-400" />
            <h2 className="text-base font-semibold text-primary">Turn on the workspace first</h2>
            <p className="max-w-md text-sm text-secondary">
              App login belongs to the workspace and is shared by its bases. Once it is on there, you can turn on the API of this base. Keys, rules and
              settings made before are kept.
            </p>
            {isAdmin ? (
              <Button icon={<Building2 className="w-4 h-4" />} onClick={() => navigate(`/workspace/${workspaceId}/developer`)}>
                Open workspace Developer
              </Button>
            ) : (
              <p className="text-sm text-secondary">Ask an owner or co-owner of the workspace to turn it on.</p>
            )}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex">
            {/* Left menu. Locked screens show why (NEEDS). */}
            <nav className="flex flex-col w-[15.5rem] shrink-0 border-r bg-gray-50 px-3 py-4 gap-y-4 overflow-y-auto" aria-label="Developer sections">
              {menu.map((group) => (
                <div key={group.title} className="flex flex-col gap-y-0.5">
                  <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{group.title}</div>
                  {group.items.map(({ key, label, icon: Icon }) => {
                    const isActive = screen === key;
                    const disabled = !isOpen(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={disabled}
                        title={disabled ? (viewOnly ? 'The API of this base is off' : LOCK_HINT[NEEDS[key]]) : undefined}
                        onClick={() => navigate(`${developerPath}/${key}`)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`relative w-full flex items-center gap-2.5 px-3 py-[0.5625rem] rounded-xl text-sm text-left transition-colors duration-200 ${
                          isActive
                            ? 'bg-card shadow-xs font-medium text-primary'
                            : disabled
                              ? 'text-gray-500 cursor-not-allowed'
                              : 'text-gray-700 hover:bg-gray-100'
                        }`}
                      >
                        {isActive && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-green-600" />}
                        <Icon className={`w-4 h-4 shrink-0 ${disabled ? 'text-gray-300' : 'text-gray-500'}`} />
                        <span className="flex-1 truncate">{label}</span>
                        {disabled && <Lock className="w-3.5 h-3.5 text-gray-400" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            {/* Content */}
            <main className={`flex-1 min-w-0 ${shown === 'reference' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
              {error && !status && !(viewOnly && baseApi.data) ? (
                <div className="px-10 py-8 text-sm text-red-600" role="alert">
                  {(error as Error).message}
                </div>
              ) : viewOnly && baseApi.data ? (
                <ViewOnlyScreen screen={shown} baseId={baseId as string} api={baseApi.data} />
              ) : status ? (
                <ScreenFor screen={shown} baseId={baseId as string} workspaceId={workspaceId as string} status={status} />
              ) : null}
            </main>
          </div>
        )}
      </div>
    </div>
  );
};

export const StatusPill: React.FC<{ on: boolean; label: string }> = ({ on, label }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${
      on ? 'bg-brand-50 text-green-700 ring-brand-300' : 'bg-gray-100 text-gray-600 ring-gray-200'
    }`}
  >
    <span className={`w-1.5 h-1.5 rounded-full ${on ? 'bg-green-500' : 'bg-gray-400'}`} />
    {label}
  </span>
);

// The content of each screen; the page shows Overview in place of a locked one
const ScreenFor: React.FC<{ screen: DeveloperScreen; baseId: string; workspaceId: string; status: AppAuthStatus }> = ({ screen, baseId, workspaceId, status }) => {
  const props = { baseId, workspaceId, status };
  switch (screen) {
    // The base API's own docs: every endpoint, with request and response examples
    case 'reference':
      return <ApiDocsView baseId={baseId} embedded actions={<DownloadDocsButton status={status} />} />;
    // Every request to the base API, with filters and the full request and response
    case 'requests':
      return <DeveloperLogs baseId={baseId} />;
    case 'keys':
      return <KeysScreen {...props} />;
    case 'docs':
      return <DocumentationScreen {...props} />;
    case 'logs':
      return <LogsScreen baseId={baseId} basePath={status.api.base_path} />;
    case 'storage':
      return <StorageScreen {...props} />;
    default:
      return <OverviewScreen {...props} />;
  }
};

// The screens of VIEW_ONLY_MENU; they use only routes a maintainer may call
const ViewOnlyScreen: React.FC<{ screen: DeveloperScreen; baseId: string; api: BaseApiStatus }> = ({ screen, baseId, api }) => {
  switch (screen) {
    case 'logs':
      return <LogsScreen baseId={baseId} basePath={api.base_path} viewOnly />;
    case 'requests':
      return <DeveloperLogs baseId={baseId} />;
    default:
      return <ApiStatusScreen api={api} />;
  }
};

export const NoAccess: React.FC<{ onClose: () => void; workspace?: boolean }> = ({ onClose, workspace }) => (
  <div className="flex-1 flex items-center justify-center p-8">
    <div className="max-w-md text-center">
      <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
        <Lock className="w-5 h-5 text-gray-500" />
      </div>
      <h2 className="text-[15px] font-semibold text-primary">Only owners and co-owners</h2>
      <p className="mt-1 text-sm text-secondary">
        The Developer section manages {workspace ? 'the app login of this workspace' : 'this base’s API, app login and access rules'}. Ask an owner of the
        workspace for access.
      </p>
      <Button className="mt-5" onClick={onClose}>
        Close
      </Button>
    </div>
  </div>
);

export default DeveloperPage;
