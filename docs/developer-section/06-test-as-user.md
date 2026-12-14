# Developer › Test as user (base-ui)

UI code flow of screen 6. Backend: sereni-base `docs/developer-section/06-test-as-user.md`.

Shared pieces: `src/pages/developer/screens/ui.tsx` (Screen, Card, Toggle, Modal, Tabs, Badge, CopyButton, …), `src/hooks/useDeveloper.ts`, `src/service/developerService.ts` (with `developerMock.ts` behind `VITE_DEVELOPER_MOCK=true`) and `src/types/developer.ts`. `DeveloperPage` renders the screen for `:screen` once the API is on (`ScreenFor`).

## Flow

```
TestAsUserScreen (src/pages/developer/screens/TestAsUserScreen.tsx; ?user=<id> preselects a user)
├─ As: Anonymous or a user (find by email: useAppUsers, 8 results)
├─ Table: the base's supported tables (useAppRules); Action: Read | Write
├─ Run test → useTestAccess → POST /base/{id}/app-rules/test {user_id ('' = Anonymous), table_id, action}
└─ ResultCard
   ├─ Allowed / Denied (403), "Decided by <role: Read all rows of Orders>", through Anonymous when so
   ├─ denied: "Any of these would allow it" + Open Roles & rules
   └─ read allowed: first rows (6 columns), or the note when own rows can't be shown yet
```
