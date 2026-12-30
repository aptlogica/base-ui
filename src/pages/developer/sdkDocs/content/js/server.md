# On a server

A server can work in two ways. Choose for each task.

| You want | Key | Rules apply |
|---|---|---|
| A job without a user, such as a nightly import | Secret | No, everything is open |
| To act for a signed-in user of your app | Public, with the user's access token | Yes, those of the user |

## With a secret key

```ts
import { createClient } from '@serenibase/js'

export const admin = createClient({
  url: process.env.SERENIBASE_URL!,
  key: process.env.SERENIBASE_SECRET_KEY!,
})
```

One such client can serve all requests: it holds no login. Keep the key in the environment settings of your server or a secrets manager, not in your code or Git.

> A setting whose name starts with `VITE_`, `NEXT_PUBLIC_` or `REACT_APP_` ends up in your website. Never put a secret key in one.

## Act as the user

> **Never share one signed-in client between users.** Everyone would act as whoever signed in last.

Make a client for each request, with the token that your frontend sent:

```ts
import { createClient } from '@serenibase/js'

export function clientFor(accessToken: string) {
  return createClient({
    url: process.env.SERENIBASE_URL!,
    key: process.env.SERENIBASE_PUBLIC_KEY!, // pk_, with a secret key the rules wouldn't apply
    auth: { accessToken },
  })
}
```

Such a client stores and renews nothing. When the token has expired, calls throw `invalid_token`: answer your frontend with a `401`.

## Who is calling?

`getUser(accessToken)` asks SereniBase whose token it is, and throws an `AuthError` when it isn't valid. Do this before you use the secret key for someone.

```ts
import { AuthError } from '@serenibase/js'

export async function handle(request: Request): Promise<Response> {
  const token = request.headers.get('Authorization')?.replace(/^Bearer /, '')
  if (!token) return new Response('Sign in first', { status: 401 })
  try {
    const user = await admin.auth.getUser(token)
    const order = await admin.table('Orders').create({ Name: 'Paid order' }, { owner: user.sub })
    return Response.json({ id: order.id })
  } catch (error) {
    if (error instanceof AuthError) return new Response('Sign in again', { status: 401 })
    throw error
  }
}
```

### Get the token to your server

The SDK keeps the access token to itself. `signIn` returns it once, but it is renewed later. If your own server needs the user's token, let your server do the signing in, and keep the tokens in its own session or in an `HttpOnly` cookie.

```ts
const client = createClient({ url, key: 'pk_live_...' }) // a new client for this sign-in
const tokens = await client.auth.signIn({ email, password })
tokens.access_token // for clientFor()
tokens.refresh_token // works once: save the new one each time
tokens.expires_in // seconds
```

## Import many records

```ts
for (let i = 0; i < rows.length; i += 100) {
  await admin.table('Products').createMany(rows.slice(i, i + 100), {
    idempotencyKey: `import-${importId}-${i}`, // running the import again saves nothing twice
  })
}
```

A secret key may send 600 requests per minute. When the limit is reached, the SDK waits if the server asks for 10 seconds or less. Otherwise it throws a `RateLimitError` with `retryAfter`.
