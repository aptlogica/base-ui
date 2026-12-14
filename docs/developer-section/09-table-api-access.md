# Table settings › API access (base-ui)

UI code flow of screen 9. Backend: sereni-base `docs/developer-section/09-table-api-access.md`.

## Files

| File | Role |
|---|---|
| `src/pages/TableSettingsPage.tsx` | New section `apiAccess` ("API access", globe icon) in the left menu |
| `src/components/modals/tableSettings/ApiAccessPanel.tsx` | The panel |

## Flow

```
ApiAccessPanel(table)
├─ not owner or co-owner (useWorkspaceAccess, or 403) → "Only owners and co-owners…"
├─ useAppAuthStatus: API off → "Open Developer"
├─ useAppRules → the table's target (by table ID); unsupported or pending → notes, selects disabled
├─ one row per role: Read and Write (No access / Own rows / All rows; Anonymous has no Own)
├─ draft → changesOf (from RulesScreen) → useSaveRules → PUT /base/{id}/app-rules
└─ links: Test as user, All tables' rules
```

The page test mocks the panel (`src/pages/__tests__/TableSettingsPage.test.tsx`).
