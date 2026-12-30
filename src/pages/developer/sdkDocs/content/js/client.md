# Client

`createClient` connects to **one base**. It sends nothing by itself: the first call does. Make one client in a file of its own and import it where you need it.

```ts
import { createClient } from '@serenibase/js'

export const sb = createClient({
  url: 'https://api.example.com/api/v1/bs_8f3k2m9qx7',
  key: 'pk_live_...',
})
```

## Address and key

Copy the **Base URL** from **Developer > Overview** and a key from **Developer > API keys**. You can also give the server address and the ID of the base separately:

```ts
const sb = createClient({ url: 'https://api.example.com', baseId: 'bs_8f3k2m9qx7', key: 'pk_live_...' })
```

A wrong address or key format throws a `TypeError` at once.

## All options

| Option | Default | What it does |
|---|---|---|
| `url` | required | The Base URL, or the server address together with `baseId` |
| `baseId` | from `url` | `bs_...` |
| `key` | required | `pk_` for apps, `sk_` for servers only |
| `keys` | `'name'` | How records name their fields: `'name'` or `'id'` |
| `timeoutMs` | `30000` | How long one attempt may take, in milliseconds |
| `maxRetries` | `2` | How often a request is repeated when that is safe. `0` turns it off |
| `fetch` | the built-in one | Your own `fetch`, for tests or special runtimes |
| `auth.storage` | `sessionStorage` in browsers, memory elsewhere | Where the login is kept: see [Stay signed in](auth.md#stay-signed-in) |
| `auth.autoRefresh` | `true` | Renews the access token by itself |
| `auth.accessToken` | none | Acts as the user of this token: see [On a server](server.md#act-as-the-user) |

## Names or IDs

Tables and fields go by name or by ID. Names are easier to read, and upper and lower case count. IDs keep working when someone renames the table or field.

```ts
await sb.table('Orders').where('Status', 'eq', 'Open').list()
await sb.table('tbl_7c1e0a4f9b2d').where('fld_2b3c4d5e6f70', 'eq', 'Open').list()
```

With `keys: 'id'` the records you get name their fields by ID too:

```ts
const byId = createClient({ url, key, keys: 'id' }) // for every table
const orders = sb.table('tbl_7c1e0a4f9b2d', { keys: 'id' }) // or for one
```

## Find out what a base contains

`sb.tables` lists the tables the caller may read, with their fields. Use it to build an app that works with any base.

```ts
for (const { id, name } of await sb.tables.list()) {
  const { fields } = await sb.tables.get(id)
  console.log(name, fields.map((f) => `${f.name}: ${f.type}`))
}
```

A field has `id`, `name`, `type` and `read_only`. Select fields add `options`, and link fields add `linked_table_id`. `sb.tables.columns(table)` also gives the database types, the primary key and the constraints.

## Options of one call

Every call that contacts the server takes `signal` and `timeoutMs` in its last argument, except `auth.refresh()`:

```ts
const stop = new AbortController()
const search = sb.table('Orders').search('acme').list({ signal: stop.signal, timeoutMs: 5000 })
stop.abort() // search now throws the reason of the signal
```

## Calls without a method

`sb.request` calls an endpoint that this version has no method for. `path` is below the Base URL and must be encoded already.

```ts
const { data, meta } = await sb.request('GET', '/tables', { query: { limit: 10 } })
```

It throws the same errors as the other methods. For a `POST` that supports it, give an `idempotencyKey`, and the SDK can repeat the request safely.
