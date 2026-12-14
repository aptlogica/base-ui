# Developer › Logs & usage (base-ui)

UI code flow of screen 7. Backend: sereni-base `docs/developer-section/07-logs-usage.md` (existing log routes).

Shared pieces: `src/pages/developer/screens/ui.tsx` (Screen, Card, Toggle, Modal, Tabs, Badge, CopyButton, …), `src/hooks/useDeveloper.ts`, `src/service/developerService.ts` (with `developerMock.ts` behind `VITE_DEVELOPER_MOCK=true`) and `src/types/developer.ts`. `DeveloperPage` renders the screen for `:screen` once the API is on (`ScreenFor`).

## Flow

```
LogsScreen (src/pages/developer/screens/LogsScreen.tsx)
├─ UsageCard: useApiUsage(baseId, 7)
│  └─ per day window: 3 × GET /base/{id}/api/logs/count (all, status=403, level=error)
│     stat tiles (requests, denied with %, errors); one-series bar chart of requests per day with a hover
│     tooltip carrying all three numbers; "Show as table" for the same data
├─ filters in one row: time range (1 h, 24 h, 7 d), outcome (all, 403, 500, error level), method, table, search (Enter)
│  the window is fixed when filters change or on Refresh, so "Load more" stays in the same window
├─ useApiLogs (useInfiniteQuery) → GET /base/{id}/api/logs?…&limit=50&cursor=<next_cursor>
└─ rows: time, method + path (+ error message), status badge, duration; a row opens request ID (copy),
   route, table, error code, the friendly text and suggestion, request and response bodies
```
