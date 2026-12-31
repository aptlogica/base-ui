# Developer › Roles & rules (base-ui)

UI code flow of screens 4 and 4b. Backend: sereni-base `docs/developer-section/04-roles-rules.md`.

Shared pieces: `src/pages/developer/screens/ui.tsx` (Screen, Card, Toggle, Modal, Tabs, Badge, CopyButton, …), `src/hooks/useDeveloper.ts`, `src/service/developerService.ts` and `src/types/developer.ts`. `DeveloperPage` renders the screen for `:screen` once the API is on (`ScreenFor`).

## Files

| File | Role |
|---|---|
| `src/pages/developer/screens/RulesScreen.tsx` | `RoleList` on the left; the chosen role's header, switch, Tables / Storage folders tabs and rules (`RoleRules`) on the right; the role dialogs. Exports `cellIn`, `changesOf` (also used by Table settings › API access) |
| `useAppRules`, `useSaveRules` | `GET/PUT /base/{id}/app-rules` |
| `useRoleMutations` | create, rename/describe, delete roles; `settings` saves default roles and `anonymous_for_signed_in` |
| `useRoleMembers` | Users per role and users without one, from `GET /workspace/{id}/app-users` (first 500; beyond that counts show `+` and "Also give to …" is hidden) |
| `useGiveRole` | Gives a role to the users without one: reads each user's roles again, then `PUT /base/{id}/app-users/{uid}/roles` |

## Flow

```
RulesScreen (?tab=folder opens Storage folders; fills the popup: on a wide one only the custom roles and the rows scroll)
├─ RoleList: search; built-in and custom roles with their users and tables. Opens on the role new users get
├─ chosen role: Rename, ⋯ (edit description, delete); "New users get this role" (default_roles) with
│  "Also give to N users without a role"; on Anonymous: "Anonymous rules also apply to signed-in users"
│  Tabs: Tables, Storage folders, Management (?tab=management). Management: "User management" and "Base management"
│  switches (custom roles; PATCH app-roles/{name} {manage_users | manage_base}, this base only, saved at once; asks before
│  turning on; hidden when the server sends neither; says so when the matching API is off in Overview)
├─ pending tables or folders → amber note with "Sync now" (POST app-auth/sync)
├─ RoleRules: rows = tables or folders, each with a Read + Write select, search, "Only with access";
│  ticked rows are set together (None/Own/All;
│  Anonymous has no Own); unsupported or pending rows are disabled; changed cells are tinted
├─ draft {"kind|role|target": cell} → changesOf(rules, draft) → [{role, kind, target, read, write}]
└─ sticky bar "N unsaved rules … Discard | Save rules" → PUT app-rules → the new grid into the cache
```
