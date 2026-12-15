# Developer › Overview (base-ui)

This is the UI code flow for screen 1 of the Developer section. For the backend side, see sereni-base `docs/developer-section/01-overview-app-auth.md`.

## Entry points

| From | How |
|---|---|
| Base header `</>` button (`HeaderMembers`) | Owners and co-owners; opens the Developer popup. It replaces the former Base API popup, see [11-base-api-reference-requests.md](11-base-api-reference-requests.md) |
| Base menu (⋮) on the home page and in the breadcrumb | "Developer" item. `BaseMenuWrapper` shows it when `useWorkspaceAccess(base.workspace_id).isAdmin` is true (owner or co-owner) and navigates to `/workspace/:ws/base/:base/developer` |
| URL | `/workspace/:workspaceId/base/:baseId/developer/:screen?`. `screen` is one of `overview`, `keys`, `docs`, `reference`, `login`, `rules`, `users`, `test`, `logs`, `requests`, `storage`; anything else shows `overview`. On a direct link or a reload, the workspace's home page is behind the popup |

## Files

| File | Role |
|---|---|
| `src/App.tsx` | Renders the page behind, and the Developer route (in `PrivateRoute`) as a popup over it |
| `src/hooks/useDeveloperPopup.ts` | Whether the popup is open, which page is behind it, and `close`, which returns to that page |
| `src/pages/developer/DeveloperPage.tsx` | The large popup: header (base name, API pills, close button), grouped left menu, access check, and screen switch |
| `src/pages/developer/screens/OverviewScreen.tsx` | Screen 1 |
| `src/pages/developer/screens/*Screen.tsx` | Screens 2 to 8 and Documentation, see `02-…` to `10-…` in this folder |
| `src/hooks/useDeveloper.ts` | react-query hooks: `useAppAuthStatus`, `useEnableAppAuth`, `useDisableAppAuth`, `useSyncAppAuth` |
| `src/service/developerService.ts` | HTTP calls to sereni-base, the `DeveloperApiError` type, and the optional in-memory mock |
| `src/types/developer.ts` | `AppAuthStatus` and related types, matching sereni-base `dto.AppAuthStatus` |
| `src/components/common/BaseMenu.tsx` | The `onOpenDeveloper` and `canOpenDeveloper` props |
| `src/components/common/Breadcrumb.tsx`, `src/pages/HomePage.tsx` | Their `BaseMenuWrapper`s pass `isAdmin` and the navigation |

## Flow

```
DeveloperPage
├─ effect: updateClientWorkspaceAndBase(ws, base) and the navigation store
│  (kept on this base while open; the page behind gets its own selection back on close)
├─ access: useWorkspaces() loaded and useWorkspaceAccess(ws).isAdmin
│     not owner or co-owner, or the server answers 403 → "Only owners and co-owners"
├─ useAppAuthStatus(baseId) → GET /api/v1/base/{id}/app-auth → AppAuthStatus
├─ header: Developer and the base name, API on|off pills, close (X or Escape)
├─ menu: Overview is always enabled; the other items are disabled (lock icon) until state = on
└─ main: ScreenFor(screen): OverviewScreen until the API is on, then the screen of the URL

OverviewScreen(status)
├─ state off      → "Turn on the API for <base>?" card
│                    button disabled when status.configured = false
├─ turning on     → progress card (while the POST runs)
├─ state failed   → error card with the server's message, and "Try again" (the same POST)
└─ state on       → API card: bs_ ID with copy, date turned on, shared app login, Turn off
                    Setup checklist: done/pending/todo, "N of 5 done", links to other screens
                    Check before going live: server warnings, "Sync now" for pending tables
                    Connect your app: snippet with the API URL and bs_ ID
```

| Action | Hook | Route | After |
|---|---|---|---|
| Turn on API / Try again | `useEnableAppAuth` | `POST /base/{id}/app-auth` | The response replaces the cached status. On error the status is refetched, so the screen shows the `failed` state the server recorded |
| Turn off (after `DeleteConfirmModal`) | `useDisableAppAuth` | `DELETE /base/{id}/app-auth` | The response replaces the cached status. A toast confirms |
| Sync now | `useSyncAppAuth` | `POST /base/{id}/app-auth/sync` | The response replaces the cached status. Toast: success when in step, otherwise a warning |

Every route answers with the full status, so no extra request is made after a change.

## HTTP

The SDK (`serenibase-sdk`) has no app-auth methods and keeps its HTTP client private. `developerService.ts` therefore creates its own axios client with:

- base URL `${VITE_API_BASE_URL}/api/v1`, the same as the SDK client
- `Authorization: Bearer` from `getStoredToken()`, which refreshes an expired token
- the `workspace` and `base` headers from the navigation store

Errors become `DeveloperApiError(message, code, status)`. The message is sereni-base's `error.message`, for example "Login service unreachable, nothing was changed". The code is `APA_1001`–`APA_1005`.

When the SDK gains these methods, swap `developerService` to use them. The hooks and screens don't change.

## Mock mode

Set `VITE_DEVELOPER_MOCK=true` to answer every call from memory:

- Turning on takes 1.5 s.
- After turning on, one table ("Suppliers") is pending until you press "Sync now".

Use it to try the screens without sereni-auth.

## Checklist keys

The server sends `checklist[]` with `key`, `done`, `pending` and `detail`. The screen maps each key to a title and a link (`STEPS` in `OverviewScreen.tsx`):

| Key | Title | Link |
|---|---|---|
| `api_on` | API on | API keys |
| `keys_made` | Keys made | API keys |
| `rules_set` | Access rules set | Roles & rules |
| `grants_in_step` | Rules in step with the login service | "Sync now" while pending |
| `login_settings_saved` | Login settings saved | Login settings |

## Not yet

- The SDK snippet has a placeholder key until API keys (screen 2) exist.
- The app user count shown in the mockup ("1,284 app users") needs the App users feature.
- No unit tests yet: vitest fails to start locally (`src/test/setup.ts` sets `localStorage` on a getter-only window; vitest 5 is installed while `package.json` asks for ^4).
