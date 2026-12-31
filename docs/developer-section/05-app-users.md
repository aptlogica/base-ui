# Developer › App users (base-ui)

UI code flow of screen 5. Backend: sereni-base `docs/developer-section/05-app-users.md`.

Shared pieces: `src/pages/developer/screens/ui.tsx` (Screen, Card, Toggle, Modal, Tabs, Badge, CopyButton, …), `src/hooks/useDeveloper.ts`, `src/service/developerService.ts` and `src/types/developer.ts`. `DeveloperPage` renders the screen for `:screen` once the API is on (`ScreenFor`).

## Files

| File | Role |
|---|---|
| `src/pages/developer/screens/UsersScreen.tsx` | List, side panel, Add user and Edit user dialogs |
| `useAppUsers(ws, base, {search, status, page, page_size})` | `GET /workspace/{ws}/app-users?base_id=…` (keeps the previous page while loading) |
| `useAppUser` | `GET /workspace/{ws}/app-users/{uid}?base_id=…` (roles, sessions, last email); refetches while that email is queued |
| `useAppUserMutations` | create, createMany (`POST /workspace/{ws}/app-users/bulk`), update, remove, action (`POST …/{uid}/{action}`), roles (`PUT /base/{id}/app-users/{uid}/roles`) |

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
│  ├─ last email: queued, sent or failed, with "Send again" when it failed
│  └─ actions by status: send invite again (pending, invited) or verification again (pending, signed up), both when
│     `pending_reason` is missing, activate (pending), send verification again (unverified),
│     send password reset, block (confirm) / unblock, delete (confirm)
└─ Add user → AddUserModal: invite by email (needs a redirect address) or set a password;
   required names and attributes from the user profile; roles preset to the base's default roles.
   "Several users": up to 50 pasted emails with the same roles, apps, attributes and, without invite, password. Sent 10 per
   request; the dialog then lists a result per email and can try the failed ones again. Not for workspaces that require names
```

## From a customer's server

`/api/v1/{bs}/users` does the same from a server: add or invite with roles, list, get, set roles, block, unblock. Not edit or delete.

| Where in the UI | What |
|---|---|
| Overview › Base API card › **User management API** | The per-base switch (`user_management` in `PATCH /base/{id}/api/settings`), off by default. Turning it on asks first, because a block works on every base of the workspace. Shown only with app login on (or while the switch is on), and only when the server sends `user_management` |
| API keys › New key › **Can manage app users** | `users_manage`, secret keys only |
| Roles & rules › Management › **User management** | Lets a custom role's users call the same routes from the app, with the public key and their token |
| API reference › User management | `src/components/platform/docs/apiDocsUsers.ts` |

Sign-up takes no role. The default roles ("New users get this role" on Roles & rules) are for new accounts only, not for an existing account's first login to this base.
