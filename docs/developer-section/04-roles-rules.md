# Developer › Roles & rules (base-ui)

UI code flow of screens 4 and 4b. Backend: sereni-base `docs/developer-section/04-roles-rules.md`.

Shared pieces: `src/pages/developer/screens/ui.tsx` (Screen, Card, Toggle, Modal, Tabs, Badge, CopyButton, …), `src/hooks/useDeveloper.ts`, `src/service/developerService.ts` (with `developerMock.ts` behind `VITE_DEVELOPER_MOCK=true`) and `src/types/developer.ts`. `DeveloperPage` renders the screen for `:screen` once the API is on (`ScreenFor`).

## Files

| File | Role |
|---|---|
| `src/pages/developer/screens/RulesScreen.tsx` | Roles card, Tables / Storage folders tabs with `RuleGrid`, the role dialog. Exports `RuleGrid`, `cellIn`, `changesOf` (also used by Table settings › API access) |
| `useAppRules`, `useSaveRules` | `GET/PUT /base/{id}/app-rules` |
| `useRoleMutations` | create, rename/describe, delete roles; `settings` saves default roles and `anonymous_for_signed_in` |

## Flow

```
RulesScreen (?tab=folder opens Storage folders)
├─ Roles card: built-in roles first; custom roles with "New users get it" (default_roles), edit, delete
│  toggle "Anonymous rules also apply to signed-in users"
├─ pending tables or folders → amber note with "Sync now" (POST app-auth/sync)
├─ RuleGrid: rows = tables or folders, columns = roles, each cell Read + Write select (None/Own/All;
│  Anonymous has no Own); unsupported or pending rows are disabled; changed cells are tinted
├─ draft {"kind|role|target": cell} → changesOf(rules, draft) → [{role, kind, target, read, write}]
└─ sticky bar "N unsaved rules … Discard | Save rules" → PUT app-rules → the new grid into the cache
```
