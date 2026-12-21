// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { useCallback, useState } from 'react';
import { matchPath, useLocation, useNavigate, type Location } from 'react-router-dom';

export const DEVELOPER_ROUTE = '/workspace/:workspaceId/base/:baseId/developer/:screen?';
/** The workspace's Developer: what every base shares */
export const WORKSPACE_DEVELOPER_ROUTE = '/workspace/:workspaceId/developer/:screen?';

// Signed-out pages: never shown behind the popup
const PUBLIC_PATHS = ['/login', '/forgot-password', '/reset-password'];
const isPublicPath = (path: string) => PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

// The Developer section is a popup with its own URL. While it is open, the page it was opened from stays
// rendered behind it; on a direct link or a reload that is the workspace's home page.
export const useDeveloperPopup = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const match = matchPath(DEVELOPER_ROUTE, location.pathname) ?? matchPath(WORKSPACE_DEVELOPER_ROUTE, location.pathname);
  const isOpen = match !== null;

  const [lastPage, setLastPage] = useState<Location | null>(null);
  if (!isOpen && !isPublicPath(location.pathname) && lastPage !== location) setLastPage(location);

  const home: Location = { pathname: `/workspace/${match?.params.workspaceId}`, search: '', hash: '', state: null, key: 'default' };
  const pageBehind = isOpen ? (lastPage ?? home) : location;

  const { pathname, search, hash, state } = pageBehind;
  const close = useCallback(
    () => void navigate({ pathname, search, hash }, { replace: true, state }),
    [navigate, pathname, search, hash, state],
  );

  return { isOpen, pageBehind, close };
};
