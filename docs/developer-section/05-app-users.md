# Developer › App users (base-ui)

UI code flow of screen 5. Backend: sereni-base `docs/developer-section/05-app-users.md`.

Shared pieces: `src/pages/developer/screens/ui.tsx` (Screen, Card, Toggle, Modal, Tabs, Badge, CopyButton, …), `src/hooks/useDeveloper.ts`, `src/service/developerService.ts` (with `developerMock.ts` behind `VITE_DEVELOPER_MOCK=true`) and `src/types/developer.ts`. `DeveloperPage` renders the screen for `:screen` once the API is on (`ScreenFor`).

## Files

| File | Role |
|---|---|
| `src/pages/developer/screens/UsersScreen.tsx` | List, side panel, Add user and Edit user dialogs |
| `useAppUsers(ws, base, {search, status, page, page_size})` | `GET /workspace/{ws}/app-users?base_id=…` (keeps the previous page while loading) |
| `useAppUser` | `GET /workspace/{ws}/app-users/{uid}?base_id=…` (roles, sessions) |
| `useAppUserMutations` | create, update, remove, action (`POST …/{uid}/{action}`), roles (`PUT /base/{id}/app-users/{uid}/roles`) |

## Flow

```
UsersScreen
├─ search (debounced 300 ms) + status filter (Active, Email not verified, Pending, Blocked) + Prev/Next
├─ table: user, status badge, roles on this base (Authenticated + custom), joined
├─ row → UserPanel
│  ├─ profile attributes; Edit → EditUserModal (email, names, custom attributes)
│  ├─ roles on this base: a checkbox per custom role → PUT roles (full list)
│  ├─ "Test as this user" → developer/test?user=<id>
│  ├─ devices (sessions) and "Sign out everywhere"
│  └─ actions by status: send invite again / activate (pending), send verification again (unverified),
│     send password reset, block (confirm) / unblock, delete (confirm)
└─ Add user → AddUserModal: invite by email (needs a redirect address) or set a password;
   required names and attributes from the user profile; roles preset to the base's default roles
```
