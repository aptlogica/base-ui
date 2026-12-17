# Developer › Storage API (base-ui)

UI code flow of screen 8. Backend: sereni-base `docs/developer-section/08-storage-api.md`.

Shared pieces: `src/pages/developer/screens/ui.tsx` (Screen, Card, Toggle, Modal, Tabs, Badge, CopyButton, …), `src/hooks/useDeveloper.ts`, `src/service/developerService.ts` (with `developerMock.ts` behind `VITE_DEVELOPER_MOCK=true`) and `src/types/developer.ts`. `DeveloperPage` renders the screen for `:screen` once the API is on (`ScreenFor`).

## Flow

```
StorageScreen (src/pages/developer/screens/StorageScreen.tsx)
├─ useStorageSettings → GET /base/{id}/app-storage
├─ draft of the settings: on/off, upload, download, delete, largest file (1–32 MB), allowed MIME types
│  sticky bar → useStorageMutations.update → PATCH app-storage
├─ Folders: list, Add folder (lower-case, digits, - _, ≤ 40) → POST app-storage/folders,
│  delete (confirm) → DELETE app-storage/folders/{name}; 409 folder_not_empty → asks again with the number of
│  files → same call with ?force=true, which deletes them; "Folder rules" → Roles & rules ?tab=folder
│  a folder change refreshes the data; unsaved settings are kept and only the folder list is taken
└─ Endpoints: the four file URLs of the base API, with copy
```
