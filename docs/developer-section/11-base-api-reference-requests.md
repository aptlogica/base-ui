# Developer › Base API, API reference and Request log (base-ui)

These three screens replace the former **Base API popup** (`BaseApiModal`) from `feat/extended-api-capabilities`. Before, a base had two menu items, "Developer" (this page) and "Base API" (the popup), for the same base API. Now there is one entry point: the **Developer** item in the base menu, and the `</>` button in the base header. Both are shown to owners and co-owners only.

## What moved where

| Base API popup | Developer page |
|---|---|
| Overview: "Enable API & app login" card | **Overview** turns the API on. sereni-base `appauth.Enable` also turns the base API on (`baseAPI.Enable`), so a second switch is not needed |
| Overview: base URL, base API ID, "Try it", live docs links, OpenAPI spec | **Base API** (`/developer/api`) |
| Overview: **Base management API** switch | **Base API** (`/developer/api`) |
| "API docs" button: `ApiDocsView` | **API reference** (`/developer/reference`). It is also linked from **Documentation** and **Base API** |
| Logs | **Request log** (`/developer/requests`), under Monitor next to **Logs & usage** |
| API keys, Login settings, App users, Roles & rules, Test as user ("Soon") | These screens already exist on the Developer page |

`/base/:baseId/developer/api-docs` (`ApiDocsPage`) stays, so direct links to the docs still work.

## Files

| File | Role |
|---|---|
| `src/pages/developer/DeveloperPage.tsx` | Menu items `api`, `reference` and `requests`, and their `ScreenFor` cases. `main` does not scroll on `reference`, because `ApiDocsView` has its own sidebar and scrolls itself |
| `src/pages/developer/screens/BaseApiScreen.tsx` | `useBaseApi(baseId)` → `EnabledApi` inside `Screen`. Shows a note if the base API was turned off elsewhere |
| `src/components/platform/DeveloperOverview.tsx` | `EnabledApi` is exported, and `padded={false}` drops its own padding inside `Screen` |
| `src/components/platform/docs/ApiDocsView.tsx` | Rendered with `embedded`. Back goes to Documentation |
| `src/components/platform/DeveloperLogs.tsx` | Rendered as is. It reads the same `GET /base/{id}/api/logs` as Logs & usage, with the full filter set and the request and response details |
| `src/components/common/HeaderMembers.tsx` | The `</>` button navigates to `/workspace/:ws/base/:base/developer` (owners and co-owners) |
| `src/components/common/BaseMenu.tsx`, `src/pages/HomePage.tsx` | The `onBaseApi` prop and the popup are removed |
| `src/types/developer.ts` | `DeveloperScreen` gains `api`, `reference` and `requests` |

## Flow

```
Base menu › Developer   or   header </> button
└─ /workspace/:ws/base/:base/developer[/:screen]
   ├─ overview   → OverviewScreen      POST /base/{id}/app-auth (also turns the base API on)
   ├─ api        → BaseApiScreen       GET  /base/{id}/api
   │                └─ Base management switch → PATCH /base/{id}/api/settings
   ├─ reference  → ApiDocsView(embedded)
   ├─ logs       → LogsScreen          GET  /base/{id}/api/logs, /logs/count
   └─ requests   → DeveloperLogs       GET  /base/{id}/api/logs, /logs/count
```

## Locking

The base API (`status.api.enabled`) and app login (`status.state === 'on'`) are two levels. The base API works without SERENI-AUTH. It can be on while app login is off: for example, it was turned on before app login existed, or the server has no SERENI-AUTH (`configured: false`). `NEEDS` in `DeveloperPage.tsx` gives each screen's level:

| Needs | Screens | Lock hint |
|---|---|---|
| nothing | Overview, Base API | (none) |
| base API on | Documentation, API reference, Logs & usage, Request log | "Turn on the base API first" |
| app login on | API keys, Login settings, Roles & rules, App users, Test as user, Storage API | "Turn on app login on Overview first" |

- The header shows "API on/off" and, once the base API is on, "App login on/off".
- **Base API** shows the enable card for the base API alone when it is off (`POST /base/{id}/api`, so no SERENI-AUTH is needed), then refreshes the Developer status so the menu unlocks.
- **Overview** says when the base API is already on, and its card becomes "Turn on app login".
