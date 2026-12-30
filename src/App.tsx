/*
Copyright (c) 2026 Aptlogica Technologies Private Limited
This file is part of software developed by Aptlogica Technologies Private Limited.
Licensed under the MIT License. See the LICENSE file in the project root
for full license information.
Websites:
https://www.aptlogica.com
https://www.serenibase.com
Support:
support@aptlogica.com
support@serenibase.com
*/

import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTable, useBaseTables, useWorkspaces } from './hooks/useApi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DefaultAuthProvider } from './auth/AuthContext';
import { PrivateRoute } from './auth/PrivateRoute';
import { AccessLevelRoute } from './auth/AccessLevelRoute';
import { useExtensions, PluginFrameworkProvider } from './core/PluginFrameworkContext';
import { AnnouncementBar, AnnouncementBarProps } from './components/AnnouncementBar';
import { initializeClientToken } from './service/clientService';
import { AppInitializer } from './components/AppInitializer';
import { registerPlugin } from './core/PluginRegistry';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import { usePluginStore, FLYOUT_WIDTH } from './stores/pluginStore';
import { ExtensionPoint } from './core/ExtensionPoint';
import { ToastProvider } from './components/common/Toast';
import Sidebar from './components/layout/sidebar/Sidebar';
import { Loader } from './components/ui/Loader';
import AdministratorPage from './pages/AdministratorPage';
import NotFoundPage from './pages/NotFoundPage';
import TableSettingsPage from './pages/TableSettingsPage';
import ExportDownloadPage from './pages/ExportDownloadPage';
import PublicGuidePage, { PUBLIC_GUIDE_PATH } from './pages/PublicGuidePage';
import { SDK_DOCS_PATH } from './pages/developer/sdkDocs/paths';
import PublicSdkDocsPage from './pages/PublicSdkDocsPage';
import DeveloperPage from './pages/developer/DeveloperPage';
import WorkspaceDeveloperPage from './pages/developer/WorkspaceDeveloperPage';
import { DEVELOPER_ROUTE, WORKSPACE_DEVELOPER_ROUTE, useDeveloperPopup } from './hooks/useDeveloperPopup';
import ApiDocsPage from './pages/ApiDocsPage';
import { useClientHeaders } from './hooks/useClientHeaders';
import { RouteContextProvider } from './contexts/RouteContext';
import { NavigationResolver } from './components/NavigationResolver';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ImportSuccessModal, type ImportSuccessSummary } from './components/modals/importer/ImportSuccessModal';

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Keep data warm to prevent duplicate calls across fast-mounting components
      staleTime: 2 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      retry: (failureCount, error: unknown) => {
        const err = error as { message?: string; response?: { status?: number } };
        if (err?.message?.includes('Token expired') || err?.response?.status === 401 || err?.response?.status === 403) {
          return false;
        }
        return failureCount < 1;
      },
    },
    mutations: {
      retry: (failureCount, error: unknown) => {
        const err = error as { message?: string; response?: { status?: number } };
        if (err?.message?.includes('Token expired') || err?.response?.status === 401 || err?.response?.status === 403) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

// TypeScript compatibility with import.meta.glob
declare global {
  interface ImportMeta {
    glob: {
      (pattern: string): Record<string, () => Promise<{ default: unknown }>>;
      (pattern: string, options: { eager: true; query?: string; import?: string }): Record<string, unknown>;
    };
  }
}

const Layout = () => {
  const { flyoutOpen, selectedWorkspace, openFlyout, closeFlyout, currentPlugin } = usePluginStore();
  const location = useLocation();
  const navigate = useNavigate();
  const importSummary = location.state?.importSummary as ImportSuccessSummary | undefined;

  // Update client headers when workspace/base changes
  useClientHeaders();

  // Track sidebar position and width (for flyout menu)
  const [sidebarPosition] = useState('left');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = sessionStorage.getItem('sidebarCollapsed');
      return saved ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  // Wrapper to update both state and sessionStorage
  const updateSidebarCollapsed = (value: boolean | ((prev: boolean) => boolean)) => {
    setSidebarCollapsed((prev: boolean) => {
      const newValue = typeof value === 'function' ? value(prev) : value;
      sessionStorage.setItem('sidebarCollapsed', JSON.stringify(newValue));
      return newValue;
    });
  };

  const sidebarWidth = sidebarCollapsed ? 20 : FLYOUT_WIDTH;

  // Auto-open flyout menu when on base/table/view routes
  useEffect(() => {
    const isBaseRoute = location.pathname.includes('/base/') || (location.pathname.startsWith('/workspace/') && location.pathname.includes('/base/'));
    const isWorkspaceRoute = location.pathname.startsWith('/workspace/') && !location.pathname.includes('/administrator') && !location.pathname.includes('/base/');

    if (isBaseRoute) {
      // Auto-open flyout menu for workspace navigation
      if (!flyoutOpen || currentPlugin !== 'workspace-flyout-menu') {
        openFlyout('workspace-flyout-menu');
      }
    }
    // Close flyout on workspace homepage and other routes
    if (isWorkspaceRoute && !isBaseRoute && flyoutOpen && currentPlugin === 'workspace-flyout-menu') {
      closeFlyout();
    }
  }, [location.pathname, flyoutOpen, currentPlugin, openFlyout, closeFlyout]);

  // Layout: header on top, then sidebar on left and view on right
  return (
    <RouteContextProvider>
      <div className="min-h-screen w-screen h-screen flex flex-col bg-background">
        {/* Header - full width at top */}
        <header className="flex items-center justify-between bg-card px-6 py-2 border-b shadow-sm shrink-0">
          <div className="flex items-center gap-2">
            <ExtensionPoint id="layout:header-left" />
          </div>
          <div className="flex items-center gap-2">
            <ExtensionPoint id="layout:header" />
          </div>
        </header>

        {/* Below header: Sidebar on left, View on right */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Layout-Integrated Flyout Menu - Left Side */}
          {sidebarPosition === 'left' && flyoutOpen && (
            <aside
              style={{ width: sidebarWidth, minWidth: sidebarWidth, maxWidth: sidebarWidth }}
              className="sidebar-flyout-bg border-r shrink-0 shadow-inner overflow-y-auto overflow-x-hidden transition-all duration-300 ease-in-out relative"
            >
              {!sidebarCollapsed && (
                <Sidebar
                  sidebarPosition={sidebarPosition}
                  sidebarWidth={sidebarWidth}
                  selectedWorkspace={selectedWorkspace}

                />
              )}
              <button
                onClick={() => updateSidebarCollapsed(!sidebarCollapsed)}
                className='absolute top-1/2 right-[-4px] border rounded-tl-full rounded-bl-full bg-gray-100 text-primary p-1 shadow-md z-40 hover:bg-gray-200 transition-colors outline-none'
                aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {sidebarCollapsed ? <ChevronRight className="w-5 h-6" /> : <ChevronLeft className="w-5 h-6" />}
              </button>
            </aside>
          )}

          {/* Main content area */}
          <main className="flex-1 p-0 overflow-y-auto no-scrollbar bg-main text-text min-w-0">
            <Outlet />
          </main>

          {/* Layout-Integrated Flyout Menu - Right Side */}
          {sidebarPosition === 'right' && flyoutOpen && (
            <aside
              style={{ width: sidebarWidth, minWidth: sidebarWidth, maxWidth: sidebarWidth }}
              className="sidebar-flyout-bg border-l shrink-0 shadow-inner overflow-y-auto overflow-x-hidden transition-all duration-300 ease-in-out relative"
            >
              {!sidebarCollapsed && (
                <Sidebar
                  sidebarPosition={sidebarPosition}
                  sidebarWidth={sidebarWidth}
                  selectedWorkspace={selectedWorkspace}
                />
              )}
              <button
                onClick={() => updateSidebarCollapsed(!sidebarCollapsed)}
                className='absolute top-1/2 left-[-8px] rounded-full bg-(--color-alpha-white) text-primary p-1 shadow-md z-40 hover:bg-gray-100 transition-colors outline-none'
                aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {sidebarCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
              </button>
            </aside>
          )}
        </div>

        {/* Overlays */}
        <ExtensionPoint id="layout:overlay" />

        <ImportSuccessModal
          open={Boolean(importSummary)}
          summary={importSummary ?? null}
          onClose={() => {
            const currentState = (location.state) || {};
            const { importSummary: _omit, ...rest } = currentState;
            void navigate(location.pathname, { replace: true, state: rest });
          }}
        />
      </div>
    </RouteContextProvider>
  );
};

const getTableResponse = (response: unknown) => {
  if (!response || typeof response !== 'object' || !('data' in response)) return null;
  const data = (response as { data?: { views?: Array<{ id: string | number; type?: string }> } }).data;
  return data ?? null;
};

const getKnownTypeSlug = (viewId?: string) => {
  const slug = (viewId || '').toLowerCase();
  const knownTypeSlugs = ['grid', 'form', 'gallery', 'kanban', 'calendar', 'gantt'];
  return knownTypeSlugs.includes(slug) ? slug : '';
};

const resolveRequestedView = (
  allViews: Array<{ id: string | number; type?: string }>,
  viewId?: string
) => {
  if (!viewId) return null;
  return allViews.find((v) => String(v.id) === String(viewId)) ?? null;
};

const resolveTypeMatchedView = (
  allViews: Array<{ id: string | number; type?: string }>,
  slug: string
) => {
  if (!slug) return undefined;
  return allViews.find((v) => String(v.type || '').toLowerCase() === slug);
};

const buildRouteView = (
  requestedView: { id: string | number; type?: string } | null,
  typeMatchedView: { id: string | number; type?: string } | undefined
) => {
  if (requestedView) {
    return { id: requestedView.id, type: requestedView.type };
  }
  if (typeMatchedView) {
    return { id: typeMatchedView.id, type: typeMatchedView.type };
  }
  return null;
};

// Wrapper for /workspace/:workspaceId/base/:baseId/table/:tableId/:viewId to provide table/view context to plugins
const TableViewRouteWrapper: React.FC = () => {
  const { baseId, tableId, viewId } = useParams();

  // Centralized table fetch so only one plugin renders and we can determine view type
  const { data: response, isLoading, isFetching, error, refetch } = useTable(tableId || '');
  if (!tableId) {
    console.error('Table ID is missing');
    return <div className="p-8 text-red-600">Table ID is required</div>;
  }
  const hasCachedData = response && typeof response === 'object' && 'data' in response;
  const isInitialLoad = isLoading && !hasCachedData;

  if (isInitialLoad) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader />
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-500 text-lg mb-2">Something went wrong</div>
          <p className="text-secondary mb-4">{String(error)}</p>
          <button onClick={() => refetch()} className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90">Retry</button>
        </div>
      </div>
    );
  }

  const tableResponse = getTableResponse(response);
  const allViews = Array.isArray(tableResponse?.views) ? tableResponse.views : [];
  const requestedView = resolveRequestedView(allViews, viewId);

  // Support URL slugs like /grid, /kanban, etc. as view type selectors
  const slug = getKnownTypeSlug(viewId);
  const isTypeSlug = Boolean(slug);
  const typeMatchedView = resolveTypeMatchedView(allViews, slug);

  // Determine effective viewType and view object passed to plugins
  const viewType = requestedView?.type || (isTypeSlug ? slug : undefined);

  // Construct props for plugins
  const table = { id: tableId, base_id: baseId || '' };
  const view = buildRouteView(requestedView, typeMatchedView);

  const routeFallback = (
    <ExtensionPoint
      id="route"
      props={{ table, view, viewType }}
      key={`route-${tableId}-${viewId}`}
    />
  );

  // If a non-slug viewId was provided but not found, show a clear message
  if (viewId && !requestedView && !isTypeSlug) {
    if (isLoading || isFetching) {
      return (
        <div className="h-full flex items-center justify-center">
          <Loader />
        </div>
      );
    }

    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-500 text-lg mb-2">Something went wrong</div>
          <p className="text-secondary">Please try again later.</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Prefer new 'view' extension point */}
      <ExtensionPoint
        id="view"
        props={{ table, view, viewType }}
        key={`view-${tableId}-${viewId}`}
        fallback={routeFallback}
      />
    </>
  );
};


const AppRoutes = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const developer = useDeveloperPopup();

  // Listen for auth_token_expired event and navigate using React Router (prevents page refresh)
  useEffect(() => {
    const handleAuthTokenExpired = () => {
      // Only navigate if we're not already on the login page
      if (location.pathname !== '/login' && !location.pathname.startsWith('/login')) {
        navigate('/login', { replace: true });
      }
    };

    globalThis.addEventListener('auth_token_expired', handleAuthTokenExpired);
    return () => {
      globalThis.removeEventListener('auth_token_expired', handleAuthTokenExpired);
    };
  }, [navigate, location.pathname]);

  return (
    <>
      <Routes location={developer.pageBehind}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
        {/* Table settings: a full page of its own, outside the Layout (no sidebar or table view) */}
        <Route
          path="/workspace/:workspaceId/base/:baseId/table/:tableId/settings/:section?"
          element={<PrivateRoute><TableSettingsPage /></PrivateRoute>}
        />
        {/* Download of an export; the "export ready" email links here */}
        {/* Open to everyone: the guide has no data of any base */}
        <Route path={PUBLIC_GUIDE_PATH} element={<PublicGuidePage />} />
        <Route path={`${SDK_DOCS_PATH}/:language?/:page?`} element={<PublicSdkDocsPage />} />
        <Route path="/exports/:jobId" element={<ExportDownloadPage />} />
        {/* Base API docs on a page of their own, for direct links; also Developer › API reference */}
        <Route path="/base/:baseId/developer/api-docs" element={<PrivateRoute><ApiDocsPage /></PrivateRoute>} />
        <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route path="/" element={<Navigate to="/workspace" replace />} />
          <Route path="/workspace" element={<ExtensionPoint id="page:homepage" />} /> {/* Handles /workspace when no workspaceId - NavigationResolver will redirect to first workspace */}
          <Route path="/workspace/:workspaceId" element={<ExtensionPoint id="page:homepage" />} />
          <Route
            path="/workspace/:workspaceId/administrator"
            element={
              <PrivateRoute>
                <AccessLevelRoute>
                  <AdministratorPage />
                </AccessLevelRoute>
              </PrivateRoute>
            }
          />
          {/* Table view route with workspace context */}
          <Route path="/workspace/:workspaceId/base/:baseId/table/:tableId/:viewId" element={<TableGuard><TableViewRouteWrapper /></TableGuard>} />
          {/* Fallback: 404 page for unmatched routes */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      {/* Developer section of a base (API, app login, access rules): a popup over the page it was opened from, for owners and co-owners; maintainers get a view-only version */}
      {developer.isOpen && (
        <Routes>
          <Route path={DEVELOPER_ROUTE} element={<PrivateRoute><DeveloperPage onClose={developer.close} /></PrivateRoute>} />
          <Route path={WORKSPACE_DEVELOPER_ROUTE} element={<PrivateRoute><WorkspaceDeveloperPage onClose={developer.close} /></PrivateRoute>} />
        </Routes>
      )}
    </>
  );
};

//loads plugins from plugins.json dynamically loaded and registered at runtime
const pluginModules = import.meta.glob('./plugins/*/index.tsx');

interface PluginConfig {
  id: string;
  path: string;
  enabled?: boolean;
}

const loadEnabledPlugins = async (): Promise<unknown[]> => {
  const config = await import('./config/plugins.json') as { plugins?: { builtin?: PluginConfig[] } };
  const builtin = config.plugins?.builtin || [];
  const enabled = builtin.filter((p) => p.enabled);
  // Build a map of plugin id to expected path
  const idToPath: Record<string, string> = {};
  enabled.forEach((p) => {
    // Normalize path to match import.meta.glob keys
    let path = p.path;
    if (!path.startsWith('./')) path = './' + path;
    if (!path.endsWith('/')) path += '/';
    path += 'index.tsx';
    idToPath[p.id] = path;
  });
  // Load plugins using import.meta.glob
  const pluginPromises = enabled.map(async (p) => {
    const importFn = pluginModules[idToPath[p.id]];
    if (!importFn) {
      console.error('Plugin not found:', idToPath[p.id]);
      return null;
    }
    try {
      const mod = await importFn();
      return mod.default;
    } catch (err) {
      console.error('Failed to load plugin', p.id, err);
      return null;
    }
  });
  const plugins = (await Promise.all(pluginPromises)).filter(Boolean);
  // Register each plugin so getRegisteredPlugins() works
  plugins.forEach((plugin) => {
    if (plugin) {
      registerPlugin(plugin as Parameters<typeof registerPlugin>[0]);
    }
  });
  return plugins;
};

// AuthProviderChooser: chooses plugin-provided or default AuthProvider, must be inside PluginFrameworkProvider
function AuthProviderChooser({ children }: Readonly<{ children: React.ReactNode }>) {
  const authProviders = useExtensions('auth:provider');
  const AuthProvider = authProviders.length > 0 ? authProviders[0].component : DefaultAuthProvider;
  return <AuthProvider>{children}</AuthProvider>;
}

const App: React.FC = () => {
  const [announcement, setAnnouncement] = useState<AnnouncementBarProps | null>({
    message: "Your free trial ends in 3 days.",
    type: "warning",
    buttons: [
      { label: "Upgrade", onClick: () => globalThis.location.href = '/billing', style: "primary" },
      { label: "Remind me later", onClick: () => setAnnouncement(null) }
    ]
  });
  const [plugins, setPlugins] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    // Initialize client token from localStorage
    initializeClientToken();
    loadEnabledPlugins()
      .then(setPlugins)
      .catch((err) => {
        setInitError(err.message || 'Failed to load plugins');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="loading">
      <Loader />
    </div>
  }
  if (initError) {
    return (
      <div className="error">
        <h2>Plugin Initialization Error</h2>
        <p>{initError}</p>
        <button onClick={() => globalThis.location.reload()}>
          Reload Application
        </button>
      </div>
    );
  }

  return (
    <PluginFrameworkProvider plugins={plugins as Parameters<typeof PluginFrameworkProvider>[0]['plugins']} defaultConfig={{}}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProviderChooser>
            {announcement && <AnnouncementBar {...announcement} />}
            <AppInitializer>
              <Router>
                <WorkspacesGuard>
                  <NavigationResolver />
                  <AppRoutes />
                </WorkspacesGuard>
              </Router>
            </AppInitializer>
          </AuthProviderChooser>
        </ToastProvider>
      </QueryClientProvider>
    </PluginFrameworkProvider>
  );
};

export default App;

// Guard that ensures workspaces are fetched once before rendering private routes
const WorkspacesGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();

  // Public routes that don't need workspace data
  const publicRoutes = ['/login', '/forgot-password', '/reset-password', PUBLIC_GUIDE_PATH];
  const isPublicRoute = publicRoutes.some(route => location.pathname === route || location.pathname.startsWith(route + '/'));

  // Only fetch workspaces if not on a public route
  const { isLoading, error } = useWorkspaces();

  // Handle 401/403 errors by forcing logout
  React.useEffect(() => {
    if (error && !isPublicRoute) {
      const err = error as { response?: { status?: number }; status?: number };
      const errorStatus = err?.response?.status || err?.status;
      if (errorStatus === 401 || errorStatus === 403) {
        // Import and call forceLogout
        import('./service/clientService').then(({ forceLogout }) => {
          forceLogout();
        }).catch(() => {
          // If forceLogout fails, at least clear tokens and redirect
          sessionStorage.clear();
          localStorage.clear();
          globalThis.location.href = '/login';
        });
      }
    }
  }, [error, isPublicRoute]);

  // If on public route, don't show loading - just render children
  if (isPublicRoute) {
    return <>{children}</>;
  }

  // If first call in flight, show a tiny centered indicator to avoid flicker
  if (isLoading) {
    return (
      <div className="w-full h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-y-3">
          <Loader size={10} />
          <div className="text-sm text-gray-600 dark:text-gray-300">Preparing your workspace…</div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

// TableGuard: ensures tables for base are present before rendering table routes
const TableGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const params = useParams();
  const baseId = String(params.baseId || '');
  const tableId = String(params.tableId || '');
  const { isLoading: tablesLoading } = useBaseTables(baseId);
  const { isLoading: tableLoading } = useTable(tableId);

  if (tablesLoading || tableLoading) {
    return (
      <div className="w-full h-[30vh] flex items-center justify-center">
        <Loader size={10} />
      </div>
    );
  }
  return <>{children}</>;
};
