# Developer › Documentation (base-ui)

UI code flow of the Documentation screen (Get started › Documentation). Backend: sereni-base `docs/developer-section/10-documentation.md`.

## Files

| File | Role |
|---|---|
| `src/pages/developer/screens/DocumentationScreen.tsx` | The screen |
| `src/pages/developer/docsUrls.ts` | `docsUrls(status)`: the addresses below |
| `src/pages/developer/screens/DeveloperGuide.tsx` | The Developer guide tab |
| `src/pages/developer/DownloadDocsButton.tsx` | "Download .md", here and in the header of API reference |
| `src/pages/developer/docsMarkdown.tsx` | Builds the file; loaded only when the button is used |
| `src/components/platform/docs/ApiDocsGuidePage.tsx` | The API reference pages that are not about one endpoint |
| `src/pages/developer/screens/UserGuide.tsx` | The User guide tab: topic list, one topic at a time, "Open this screen" |
| `src/pages/developer/screens/userGuideContent.ts` | Its text, for people who don't write code: what a screen is for, every setting with its default, steps, questions. Update a topic when its screen changes |
| `src/pages/developer/screens/userGuideCode.ts` | Its code, by the same topic key: each feature from a frontend and from a backend, with plain `fetch` (no SDK). `__BASE__` and `__KEY__` become the base's address and public key; the download and the workspace's guide leave the key out |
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
   ├─ User guide (opens first): every Developer feature in plain language, with steps, examples and common questions.
   │  "Open this screen" is disabled for screens that need app login while it is off
   ├─ Developer guide: keys and sign-in (the key header, and the App login calls), find tables and fields, read, write (Idempotency-Key), errors table.
   │  Text and examples follow sereni-base docs/api-platform/README.md
   ├─ Swagger UI: <iframe src=<base>/docs> + "Open in new tab"
   └─ ReDoc: <iframe src=<base>/redoc> + "Open in new tab"
```

## Download as Markdown

```
DownloadDocsButton → docsMarkdown({title, baseUrl}) → <base-title>-developer-docs.md
├─ User guide      ← GUIDE_TOPICS (data)
├─ Developer guide ← <DeveloperGuide> rendered, then converted
└─ API reference   ← <ApiDocsGuidePage> rendered, then converted; ENDPOINT_GROUPS (data) with every example (cURL, JavaScript, response)
```

The file is made from what the screens show, so a change to a guide or an endpoint is in the next download. The
converter knows the elements the guides use now (`BLOCKS` in `docsMarkdown.tsx`); add new ones there. Mark screen-only
parts with `data-no-export`; buttons and icons are left out already. The base's public key is not put in the file.
The base's own tables and fields are not in it either: they are in `openapi.json`, which the file links to.

The pages are framed from the API's origin; the API sends no `X-Frame-Options`, so they load in the frame. ReDoc needs
access to cdn.jsdelivr.net.
