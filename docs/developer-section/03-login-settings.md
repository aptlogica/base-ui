# Developer › Login settings and User profile (base-ui)

UI code flow of screens 3 and 3b. Backend: sereni-base `docs/developer-section/03-login-settings.md`.

Shared pieces: `src/pages/developer/screens/ui.tsx` (Screen, Card, Toggle, Modal, Tabs, Badge, CopyButton, …), `src/hooks/useDeveloper.ts`, `src/service/developerService.ts` and `src/types/developer.ts`. `DeveloperPage` renders the screen for `:screen` once the API is on (`ScreenFor`).

## Files

| File | Role |
|---|---|
| `src/pages/developer/screens/LoginSettingsScreen.tsx` | Tabs Sign-in & security, Emails, User profile (3b), This base; the template and attribute dialogs |
| `useLoginSettings` | `GET /base/{id}/app-auth/settings` → `{workspace, base}` |
| `useSaveLoginSettings(baseId, workspaceId)` | `PATCH /workspace/{ws}/app-auth/settings` then `PATCH /base/{id}/app-auth/settings`, each only when it has changes |

## Flow

```
LoginSettingsScreen
├─ draft copies of workspace and base settings; the four tabs edit the drafts
│  a blue note says the first three tabs apply to every base of the workspace
├─ workspacePatch / basePatch: only the fields that differ from the server
│  templates: changed ones, or {kind, reset: true} for "Use built-in"
│  user_profile: sent whole when changed (the server replaces the profile)
├─ sticky bar "Unsaved changes … Discard | Save changes"
└─ Save → workspace PATCH first (the part the login service may refuse), then the base PATCH
```

- Emails: the template dialog keeps `{{link}}` (except Welcome) and previews in a sandboxed iframe (no scripts). `{{expires_in}}` is previewed from the link lifetimes on the same tab (`invite_link_days`, `verify_link_days`, `reset_link_hours`); `verify_invited_users` is a switch there too.
- User profile (3b): first/last name required toggles; custom attributes (name, required, on the sign-up form, max length,
  values per user, options, pattern) with the server's name rule; at most 50.
- In the access token (`TokenCard`, on Sign-in & security): `token_user_fields` (standard details and `attribute:<name>`) and `token_roles`. They decide what the token holds and what `/auth/userinfo` answers. An attribute removed from the profile leaves the list in the same save. Turning roles on shows a warning: tokens made before have none.
- This base: redirect addresses (http/https) and allowed origins (scheme and host), at most 20 each. Invites need a redirect address.
