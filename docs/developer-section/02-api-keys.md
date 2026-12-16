# Developer › API keys (base-ui)

UI code flow of screen 2. Backend: sereni-base `docs/developer-section/02-api-keys.md`.

Shared pieces: `src/pages/developer/screens/ui.tsx` (Screen, Card, Toggle, Modal, Tabs, Badge, CopyButton, …), `src/hooks/useDeveloper.ts`, `src/service/developerService.ts` (with `developerMock.ts` behind `VITE_DEVELOPER_MOCK=true`) and `src/types/developer.ts`. `DeveloperPage` renders the screen for `:screen` once the API is on (`ScreenFor`).

## Files

| File | Role |
|---|---|
| `src/pages/developer/screens/KeysScreen.tsx` | The screen, the New key dialog and the show-once dialog |
| `useApiKeys`, `useCreateApiKey`, `useRevokeApiKey` | `GET/POST /base/{id}/api-keys`, `POST …/{keyId}/revoke` |

## Flow

```
KeysScreen
├─ useApiKeys → two cards: Public keys (pk_, prefix shown, copy button gives the full value) and Secret keys (sk_, prefix only)
│  revoked and expired keys are hidden behind "Show N revoked or expired keys"
├─ New key / Add → CreateKeyModal {name ≤ 80, kind, expires 0|30|90|365, schema_write, users_manage (secret only)}
│  └─ useCreateApiKey → ShowOnceModal {key, secret}
│       secret key: "Done" stays disabled until it is copied or "I've stored the key" is ticked
└─ Revoke → DeleteConfirmModal → useRevokeApiKey
```

Creating or revoking a key marks the Overview status stale, so "Keys made" and the Connect snippet (`status.public_key`) update.
