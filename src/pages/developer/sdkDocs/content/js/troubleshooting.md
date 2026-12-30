# Troubleshooting

Start with the `code` and `requestId` of the error. **Developer > Logs & usage** shows the same request, and for `forbidden` also which rule is missing.

## It doesn't work

| Problem | Cause |
|---|---|
| `not_found` on every call | The API of the base is off, or the address belongs to another base |
| `not_found` for one table | The name is different. Upper and lower case count |
| `forbidden` on every call | App login of the workspace is off. This also stops secret keys |
| `forbidden` only in the browser | **Allowed origins** in Login settings doesn't contain your address. Add `http://localhost:5173` or whichever you develop on |
| `forbidden` for one table | No rule allows it. Visitors who aren't signed in need a rule for **Anonymous** |
| An empty list | The table is empty, or the rule is **own rows** and the records belong to nobody |
| `unauthorized` | The key is wrong or was revoked |
| `feature_disabled` | Storage, user management or base management is off in **Developer > Overview** |
| `network_error` | The address is wrong, the server isn't running, or an `https` page calls an `http` address |
| `invalid_response` | `url` points to a website, not to the API; or the server redirects. Use the final address |
| "A secret key ... must stay on your server" | You used `sk_` in a browser. Use `pk_`, and revoke the secret key if the page was already online |

## Login

**Users must sign in again in every new tab.** That is the default. Use `localStorage` if they should stay signed in: see [Stay signed in](auth.md#stay-signed-in).

**Duplicating a tab signs one of them out.** A duplicated tab starts with a copy of the login, and a refresh token works once. `localStorage` doesn't have this problem, because the tabs take turns.

**On my server, users see each other's data.** They share one signed-in client. Make one for each request: see [Act as the user](server.md#act-as-the-user).

## Records

**`record_changed`, although nobody changed it.** You turned `updated_at` into a `Date`, which drops the last digits. Keep it as text.

**Links or files disappeared after an update.** A list is replaced as a whole. Send all of them, or use `appendFiles` for files.

**`limit` does nothing.** It belongs to the query: `.limit(20).list()`, not `.list({ limit: 20 })`.

## Limits

| What | Limit |
|---|---|
| Requests of a visitor who isn't signed in | 60 per minute for an IP address |
| Requests of a signed-in user | 120 per minute |
| Requests with a secret key | 600 per minute |
| Sign-up, sign-in and email calls | 20 per minute for an IP address |
| Records in one write | 100 |
| Records on a page | 200, and 50 when left out |
| Conditions in one query | 50 |
| Time for one read | 10 seconds |
| One file | Up to 32 MB, set for each base |

The administrator of your server can change the limits per minute.

## Not there yet

- Live updates and webhooks. [Ask for changes](reading.md#new-and-changed-records) instead.
- Values of formula fields.
- Creating or updating in one call.

## What the SDK sends about itself

Every request has the header `X-Client-Info: js/<version>`, so that support can see which version an app uses. It holds nothing else.
