# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
- Initial open-source hygiene files added.

### Changed
- Developer › Roles & rules: a Management tab. "User management" lets the users of a custom role invite, list and block this base's app users and change their roles from your app, up to what their own roles allow. "Base management" lets them create, change and delete tables and fields. Both are off by default, and need the API of the same name on Overview. Needs the matching sereni-base.
- Developer › App users: "Add user" can add several users at once: paste up to 50 emails, with the same roles and apps, by invite or with one password. Shows a result per email. Needs the matching sereni-base.
- Developer › Documentation: "Postman collection" downloads the base API as a Postman collection (`/postman.json`), next to the OpenAPI spec. Set `apiKey` after importing; `baseUrl` is filled in. Turning on a base's API no longer makes a "Web app" public key: make keys on API keys. Needs the matching sereni-base.
- Developer: app login is turned on for the whole workspace first, with "Turn on app login" on the workspace Developer's Overview. It sets up sign-in for the workspace without any app. Each base then turns its API on in its own Overview, which adds the base as an app; until the workspace is on, "Turn on API" is disabled and links to the workspace. "Turn off" on the workspace stops sign-in and every base API of the workspace, secret keys included, and keeps users, roles, rules and settings. Needs the matching sereni-base.
- Stored files are private, and their links now expire after 1 to 2 hours. Files are compared by `id`, not `url`, and "Copy link" in the attachment preview says how long the link works. Needs the matching sereni-base.
- Developer › Storage API: the largest file is 32 MB (it was 1024). Folders show how many files they have. Deleting a folder that has files asks a second time, then deletes them too. The User guide no longer says that file requests are not available.
- Developer › Roles & rules: pick a role on the left and set its rules on the right, instead of one wide grid. Roles show how many users and tables they have; "New users get this role" is a switch, and the role can also be given to users who have none yet. Tables can be searched, filtered to those with access, and ticked to set several at once.
- Developer: API keys show the name of the user who created them instead of the user ID, and Overview shows who turned on the Base management and User management APIs. Needs the matching sereni-base.
- Developer › API keys: a public key is copied when it is created, like a secret key. The copy button in the list is gone.
- API reference: the Tables group is gone; its three read endpoints are in Manage tables and Manage columns.
- The "Development only" notes about unchecked API keys are gone: the server now checks every base API request. API keys opens as soon as the base API is on, also without app login, because every request needs a key.
- The Developer section opens as a large popup over the current page instead of a full page. The breadcrumb, the back buttons and the back arrow in API reference are gone; close it with X or Escape to return to the page behind. URLs are unchanged, and a direct link shows the popup over the workspace's home page.
- One Developer entry per base: the "Base API" menu item and popup (`BaseApiModal`) are removed. Their content moved into the Developer page: base address, docs links and the Base management switch into Overview, the docs into API reference, the logs into Request log. The `</>` button in the base header opens the Developer page and is shown to owners and co-owners.
- Developer menu locks by what each screen needs. Documentation, API reference, API keys and both logs need only the base API; login settings, rules, app users, Test as user and Storage need app login. So a base whose API is on works without SERENI-AUTH, and Overview can turn on the base API alone ("Turn on base API only") when SERENI-AUTH is not configured. The header shows separate API and App login pills.
- Data rows are identified by the `row_key` the backend returns (`src/utils/rowIdentity.ts`), not by a column named `id`; row ids sent to the API are strings, and selection follows a row whose key value was edited.
- A column named `id` can be deleted from the grid and form view unless it is part of the table's primary key; only primary key columns are protected, and only the backend `system` flag marks a column as a system column.
- API docs page: record ids are described as opaque strings (`rec_…` with the default key, the row key otherwise).

### Added
- `/exports/:jobId`: the page the "export ready" email links to. It asks to log in when needed, then downloads the export.
- Developer › Documentation and API reference: **Download .md** saves the User guide, the Developer guide and the whole API reference, with every example, as one Markdown file. It uses this base's address and contains no API key.
- Developer › Overview: turning on the **Base management API** asks first and says what servers can then do. New key warns that "Can change tables and fields" also allows deleting data.
- Developer › Overview: **User management API** switch, off by default. Turning it on warns that blocking a user works on every base of the workspace. API keys: "Can manage app users" for secret keys, with the same warning. API reference: the User management endpoints (add with roles, list, set roles, block). The User guide and Developer guide explain them. Needs the matching sereni-base.
- Developer › App users: adding a user with a password says that a welcome email is sent, and tells you if it could not be.
- Developer › App users: the side panel shows whether the last email is queued, sent or failed, with "Send again" when it failed. Pending users get the right button: invite again for invited ones, verification again for those who signed up.
- Developer › Login settings › Emails: "Mark invited users as verified", how long invite, verification and reset links work, and `{{expires_in}}` in templates.
- Workspace settings › Users: "Send invite again" for pending members (`POST /user/resend-invite`).
- Developer › Documentation: a User guide tab that explains every Developer feature in plain language, with steps, examples and common questions. The former Guide tab is now Developer guide.
- API reference: App login (sign up, log in, refresh, log out, userinfo, sign-up fields, password reset, email verification) and how API keys and user tokens work. Every example sends `X-Api-Key`, and the error list has the key, login and access codes.
- Developer section of a base at `/workspace/:workspaceId/base/:baseId/developer/:screen?`, a full page outside the Layout like Table settings. Owners and co-owners only. Header with breadcrumb, API on/off pill and "Back to <base>"; grouped left menu (Get started, Users & access, Monitor, Files). Every screen except Overview stays locked until the API is on.
- Developer › Overview: turn the base API on with app login (SERENI-AUTH). Shows the off, turning-on, failed ("Try again") and on states; the base's `bs_` ID with copy; Turn off with confirmation; the setup checklist (5 steps, "Sync now" for pending access rules); "Check before going live" warnings; and a "Connect your app" snippet. Calls sereni-base `GET/POST/DELETE /base/{id}/app-auth` and `POST /base/{id}/app-auth/sync`.
- "Developer" item in the base menu (home page and breadcrumb) for owners and co-owners.
- Developer › API keys: public and secret keys (copied when created, with a "stored it" check); name, expiry and "can change tables and fields" for secret keys; revoke with confirmation.
- Developer › Login settings: sign-up, email verification, password policy, lockout, sessions, devices and token lifetime; sender name and the four email templates (edit with a sandboxed preview, or back to built-in); User profile with required names and custom attributes; this base's redirect addresses and allowed origins. One Save sends the workspace part and the base part.
- Developer › Roles & rules: roles (new, rename, delete, given to new users), "Anonymous rules also apply to signed-in users", and a grid of roles × tables and × storage folders with Read and Write set to None, Own or All; Save sends only the changed cells. Pending and unsupported tables are shown and locked.
- Developer › App users: search, status filter and paging; add with a password or invite by email; a side panel with profile, roles on this base, devices, and block, unblock, activate, sign out everywhere, password reset, resend invite or verification, and delete.
- Developer › Test as user: pick Anonymous or a user, a table and Read or Write; shows allowed or denied, the deciding rule, the rules that would allow it, and the first rows the user would see.
- Developer › Logs & usage: requests, 403s and errors of the last 7 days (bar chart with a table view) and the request log with filters, details and "Load more".
- Developer › Storage API: on/off, upload/download/delete, largest file and allowed types; folders, each with its own rules on Roles & rules.
- Developer › Documentation (Get started): the base's Swagger UI and ReDoc, framed or in a new tab, the OpenAPI spec download, the base URL with copy, and a guide (keys and sign-in, tables and fields, reading, writing, errors). Code flow: [docs/developer-section/10-documentation.md](docs/developer-section/10-documentation.md).
- Developer › Overview, restyled after the mockup: API card with the `bs_` ID and an on/off switch, and a Base API card (base URL, Try it, Swagger UI, ReDoc, OpenAPI spec, API reference, Base management switch). New Developer › API reference (the in-app API docs) and Developer › Request log. Code flow: [docs/developer-section/11-base-api-reference-requests.md](docs/developer-section/11-base-api-reference-requests.md).
- Table settings › API access: who may read and write this table through the base API, per role.
- The Overview "Connect your app" snippet is filled in with the base's public key.
- Code flows: [docs/developer-section/02-api-keys.md](docs/developer-section/02-api-keys.md) to [09-table-api-access.md](docs/developer-section/09-table-api-access.md).
- Code flow: [docs/developer-section/01-overview.md](docs/developer-section/01-overview.md).
- Developer › Overview has a **Base management API** switch (owners and co-owners) that turns the schema write APIs on or off for a base.
- API docs page documents the base management endpoints: manage tables, columns, constraints and the primary key, with request and response examples, and the new error codes (`forbidden`, `feature_disabled`, `system_column`, `in_use`, `conversion_not_allowed`, `type_not_supported`, `unavailable`).
- Import success summary now supports downloading the import log directly from inline response content (`error_rows_file_content`) as a `.txt` file.
- Import preview now displays filtered row counts so cleanup-option impact is visible immediately.

### Changed
- Import success UI now reflects backend `import_stats` values from the latest import response contract.

### Fixed
- Clearing a Formula field and saving now updates the view correctly.
- TRY ME onboarding table-name step now allows re-focusing the input after blur.
- Table deletion flow now avoids navigating when the delete API request fails (for example, forbidden responses).
- Import review preview rendering is more consistent with cleanup toggles for empty/duplicate rows.