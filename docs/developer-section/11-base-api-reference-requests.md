# Developer › Overview's Base API card, API reference and Request log (base-ui)

These replace the former **Base API popup** (`BaseApiModal`) from `feat/extended-api-capabilities`. Before, a base had two menu items, "Developer" (this page) and "Base API" (the popup), for the same base API. Now there is one entry point: the **Developer** item in the base menu, or the `</>` button in the base header. Both are shown to owners and co-owners only. The popup's content is now in **Overview**, styled after the mockup ("SereniBase Developer Section", `Main.dc.html`).

## What moved where

| Base API popup | Developer page |
|---|---|
| Overview: "Enable API & app login" card | **Overview** › "Turn on the API". sereni-base `appauth.Enable` also turns the base API on (`baseAPI.Enable`). If SERENI-AUTH is not configured, **Turn on base API only** calls `POST /base/{id}/api` |
| Overview: base URL, base API ID, "Try it", live docs links, OpenAPI spec | **Overview** › API card (`bs_` ID with copy) and **Base API** card (base URL, Try it, Swagger UI, ReDoc, OpenAPI spec, API reference) |
| Overview: **Base management API** switch | **Overview** › Base API card, after Docs; **User management API** is the row below it |
| "API docs" button: `ApiDocsView` | **API reference** (`/developer/reference`). Also linked from **Documentation** and the Base API card |
| Logs | **Request log** (`/developer/requests`), under Monitor next to **Logs & usage** |
| API keys, Login settings, App users, Roles & rules, Test as user ("Soon") | These screens already exist on the Developer page |

`/base/:baseId/developer/api-docs` (`ApiDocsPage`) stays, so direct links to the docs still work.

## Overview, top to bottom

| Base API | App login | Shown |
|---|---|---|
| off | off | Turn-on card: **Turn on API**, disabled when `configured = false`. In that case also **Turn on base API only** |
| on | off | API card (On, "App login off", `bs_` ID), Base API card, and "Turn on app login for <base>?" |
| on | on | API card with the on/off switch (turning it off asks first), Base API card, Setup checklist, Check before going live, Connect your app |
| (turning on / failed) | | The progress card, or the failed card with **Try again** |

## Files

| File | Role |
|---|---|
| `src/pages/developer/screens/OverviewScreen.tsx` | `ApiCard`, `BaseApiCard` (`useBaseApi`, `useUpdateBaseApiSettings`, `liveDocsUrls`, `getApiOrigin`), `TurnOnCard` (`useEnableAppAuth`, or `useEnableBaseApi` for the base API alone), the mockup's `Switch` |
| `src/pages/developer/DeveloperPage.tsx` | Menu items `reference` and `requests` and their `ScreenFor` cases. `main` does not scroll on `reference`, because `ApiDocsView` has its own sidebar and scrolls itself |
| `src/components/platform/docs/ApiDocsView.tsx` | Rendered with `embedded` and without a back button; the left menu is the navigation |
| `src/components/platform/DeveloperLogs.tsx` | Rendered as is. It reads the same `GET /base/{id}/api/logs` as Logs & usage, with the full filter set and the request and response details |
| `src/components/common/HeaderMembers.tsx` | The `</>` button navigates to `/workspace/:ws/base/:base/developer` (owners and co-owners) |
| `src/components/common/BaseMenu.tsx`, `src/pages/HomePage.tsx` | The `onBaseApi` prop and the popup are removed |
| `src/types/developer.ts` | `DeveloperScreen` gains `reference` and `requests` |

Removed: `BaseApiModal.tsx` and `DeveloperOverview.tsx`, with their tests.

## Flow

```
Base menu › Developer   or   header </> button
└─ /workspace/:ws/base/:base/developer[/:screen]
   ├─ overview   → OverviewScreen
   │                ├─ Turn on API          → POST /base/{id}/app-auth (also turns the base API on)
   │                ├─ Turn on base API only → POST /base/{id}/api, then the Developer status is refetched
   │                ├─ Base API card         → GET  /base/{id}/api
   │                ├─ Base management switch → PATCH /base/{id}/api/settings (turning it on asks first: deletes through the API also delete data)
   │                └─ User management switch (with app login; turning it on asks first: a block works on every base of the workspace)
   ├─ reference  → ApiDocsView(embedded)
   ├─ logs       → LogsScreen          GET  /base/{id}/api/logs, /logs/count
   └─ requests   → DeveloperLogs       GET  /base/{id}/api/logs, /logs/count
```

## Locking

The base API (`status.api.enabled`) and app login (`status.state === 'on'`) are two levels. The base API works without SERENI-AUTH. It can be on while app login is off: for example, it was turned on before app login existed, or the server has no SERENI-AUTH (`configured: false`). `NEEDS` in `DeveloperPage.tsx` gives each screen's level:

| Needs | Screens | Lock hint |
|---|---|---|
| nothing | Overview | (none) |
| base API on | API keys, Documentation, API reference, Logs & usage, Request log | "Turn on the base API first" |
| app login on | Login settings, Roles & rules, App users, Test as user, Storage API | "Turn on app login on Overview first" |

The header shows "API on/off" and, once the base API is on, "App login on/off".
