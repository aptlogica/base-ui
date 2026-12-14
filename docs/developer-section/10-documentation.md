# Developer › Documentation (base-ui)

UI code flow of the Documentation screen (Get started › Documentation). Backend: sereni-base `docs/developer-section/10-documentation.md`.

## Files

| File | Role |
|---|---|
| `src/pages/developer/screens/DocumentationScreen.tsx` | The screen; exports `docsUrls(status)` |
| `src/pages/developer/DeveloperPage.tsx` | Menu item `docs` ("Documentation", book icon) after API keys; `ScreenFor` case |
| `src/types/developer.ts` | `DeveloperScreen` gains `docs` |

No new calls: everything comes from the status already loaded (`status.api.base_path`, `status.api.public_id`, `status.public_key`).

## URLs

`docsUrls(status)`, with `VITE_API_BASE_URL` (or the page's origin) in front of the base path `/api/v1/bs_…`:

| Link | URL | Served by |
|---|---|---|
| Swagger UI | `<base>/docs` | sereni-base `internal/platform/docs_page.go` (Swagger UI files from `/swagger/`) |
| ReDoc | `<base>/redoc` | same file; ReDoc 2.1.5 from jsDelivr |
| OpenAPI spec | `<base>/openapi.json` | the base's spec, built from its tables and fields |

## Flow

```
DocumentationScreen(status)
├─ header action "OpenAPI spec" → <base>/openapi.json (new tab, download name <bs_id>-openapi.json)
├─ three link tiles (Swagger UI, ReDoc, openapi.json), each in a new tab
├─ Base URL with copy
└─ Tabs
   ├─ Guide: keys and sign-in (SDK snippet with the base's public key; note that keys and rules are enforced
   │  once the request check ships), find tables and fields, read, write (Idempotency-Key), errors table.
   │  Text and examples follow sereni-base docs/api-platform/README.md
   ├─ Swagger UI: <iframe src=<base>/docs> + "Open in new tab"
   └─ ReDoc: <iframe src=<base>/redoc> + "Open in new tab"
```

The pages are framed from the API's origin; the API sends no `X-Frame-Options`, so they load in the frame. ReDoc needs
access to cdn.jsdelivr.net.
