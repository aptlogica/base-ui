# React and other frameworks

The SDK has no parts for one framework. Make the client in a file of its own and call it wherever your framework loads data.

```ts
// src/serenibase.ts
import { createClient } from '@serenibase/js'

export const sb = createClient({
  url: 'https://api.example.com/api/v1/bs_8f3k2m9qx7',
  key: 'pk_live_...', // public, so it may be in your website
})
```

> Don't call `createClient` inside a component. Each client has its own login, and a component runs again and again.

## React

Know who is signed in:

```tsx
import { useEffect, useState } from 'react'
import { sb } from './serenibase'

export function useSignedIn() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null) // null: not known yet
  useEffect(() => {
    const check = () => { sb.auth.isSignedIn().then(setSignedIn) }
    check()
    return sb.auth.onChange(check)
  }, [])
  return signedIn
}
```

Show records, and stop the request when the component goes away:

```tsx
import { useEffect, useState } from 'react'
import type { BaseRecord } from '@serenibase/js'
import { sb } from './serenibase'

export function Orders({ status }: { status: string }) {
  const [orders, setOrders] = useState<BaseRecord[]>([])
  const [message, setMessage] = useState('')

  useEffect(() => {
    const stop = new AbortController()
    sb.table('Orders').where('Status', 'eq', status).sort('-created_at').limit(20)
      .list({ signal: stop.signal })
      .then((page) => { setOrders(page.data); setMessage('') })
      .catch((error) => { if (!stop.signal.aborted) setMessage(error.message) })
    return () => stop.abort()
  }, [status])

  if (message) return <p role="alert">{message}</p>
  return <ul>{orders.map((order) => <li key={order.id}>{order.fields.Name}</li>)}</ul>
}
```

With TanStack Query it gets shorter, and "Load more" comes for free:

```tsx
import { useInfiniteQuery } from '@tanstack/react-query'
import { sb } from './serenibase'

export const useOrders = (status: string) =>
  useInfiniteQuery({
    queryKey: ['orders', status],
    queryFn: ({ pageParam, signal }) =>
      sb.table('Orders').where('Status', 'eq', status).limit(20).cursor(pageParam).list({ signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  })
```

Clear its cache when the user signs out, so that the next user doesn't see the old records.

> In development, React runs an effect twice. Call `verifyEmail` only once, because a token works once.

## Vue and Svelte

The same calls work. In Vue:

```ts
import { onScopeDispose, ref } from 'vue'
import { sb } from './serenibase'

export function useSignedIn() {
  const signedIn = ref<boolean | null>(null)
  const check = async () => { signedIn.value = await sb.auth.isSignedIn() }
  void check()
  onScopeDispose(sb.auth.onChange(check))
  return signedIn
}
```

## Next.js, Nuxt and other server rendering

- **Code in the browser** uses the public key, as above. In Next.js, use it in files with `'use client'`.
- **Code on the server** is a backend: see [On a server](server.md). Never sign a user in with a client that all requests share.
- `sessionStorage` exists only in the browser, so the server doesn't know the login of the visitor. Load data that needs it in the browser, or let your server keep the login itself.

## Without a build step

Serve the files in `dist/esm` of the package from your own site and name them in an import map:

```html
<script type="importmap">{ "imports": { "@serenibase/js": "/vendor/serenibase/index.js" } }</script>
<script type="module">
  import { createClient } from '@serenibase/js'
</script>
```

[This example page](../../packages/js/examples/browser/index.html) works that way, with any base.

## React Native

A package of its own is planned, and this one is not tested there yet. If you try it, give a `storage` that uses the phone's secure storage: see [Stay signed in](auth.md#stay-signed-in).
