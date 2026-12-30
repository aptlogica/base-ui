# Introduction

`@serenibase/js` connects your own website, app or server to a SereniBase base. It signs your users in, reads and saves records and stores files, so you don't write HTTP requests yourself.

```ts
import { createClient } from '@serenibase/js'

const sb = createClient({
  url: 'https://api.example.com/api/v1/bs_8f3k2m9qx7',
  key: 'pk_live_...',
})

await sb.auth.signIn({ email: 'asha@example.com', password: 'a long password' })
const page = await sb.table('Orders').where('Status', 'eq', 'Open').limit(20).list()
console.log(page.data)
```

## What it does

| Feature | What you get | Page |
|---|---|---|
| Any base | Tables and fields are ordinary text, by name or ID. Nothing about your base is built in | [Client](client.md) |
| Records | Filters, search, sorting, pages, linked records and totals | [Read records](reading.md) |
| Safe writes | Bulk changes, counters, and protection against overwriting someone else's change | [Write records](writing.md) |
| Login | Sign-up, sign-in, passwords and email links. Tokens renew by themselves | [Sign users in](auth.md) |
| Files | Upload with progress, download, and links for images | [Files](files.md) |
| Management | App users, tables and columns, from your own server | [App users](app-users.md), [Tables and columns](schema.md) |
| Errors | One error class with a stable `code`. Requests are repeated only when that is safe | [Errors](errors.md) |
| Types | Works without any. Describe your tables to have them checked | [TypeScript](typescript.md) |

## Where it runs

| Place | State |
|---|---|
| Current browsers | Tested in Chrome |
| Node.js 20 or newer | Tested in Node 26 |
| Edge runtimes, such as Cloudflare Workers | Uses only standard `fetch`. Not tested yet |
| React Native | A package of its own is planned. This one is not tested there |

The package has no dependencies. It contains ES modules, CommonJS and TypeScript types.

## Public or secret key?

A base has two kinds of API key. If users can see your code, use the public one.

| Key | Use it in | What it may do |
|---|---|---|
| `pk_` public | Websites, apps, anywhere | What **Roles & rules** allow. A table without rules is locked |
| `sk_` secret | Your own server only | Everything in the base. Rules don't limit it |

The SDK refuses a secret key in a browser or an app. There is no option to turn that off.

## Not the same as `serenibase-sdk`

The older package `serenibase-sdk` belongs to the SereniBase dashboard and signs in people who work in SereniBase. This package is for your own app and its users.

## Next

Go on with [Getting started](getting-started.md): from nothing to a page that signs in, shows records and adds one.
