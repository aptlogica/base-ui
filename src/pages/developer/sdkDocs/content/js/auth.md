# Sign users in

`sb.auth` is for the people who use **your app**. It needs a public key. After signing in, every call is made as that user, and the rules of their roles apply.

```ts
await sb.auth.signIn({ email, password })
const user = await sb.auth.getUser() // user.sub is the ID
await sb.auth.signOut()
```

## Sign up

```ts
await sb.auth.signUp({
  email,
  password,
  firstName: 'Asha',
  redirectUrl: 'https://myapp.com/callback',
})
```

Signing up doesn't sign the user in. If the workspace asks for a confirmed email, the user first opens the link in the email. `redirectUrl` is the page of your app that the link opens. It must be saved in **Login settings > Redirects & origins**, exactly as you send it.

`sb.auth.getSignUpForm()` returns the fields and attributes the workspace takes, to build the form from. Attributes are lists, also with one value: `attributes: { company: ['Acme'] }`.

## Show the right page

```ts
sb.auth.onChange((event) => {
  if (event === 'SIGNED_OUT') location.href = '/login'
})
if (!(await sb.auth.isSignedIn())) location.href = '/login'
```

| Event | When |
|---|---|
| `SIGNED_IN` | After `signIn` |
| `SIGNED_OUT` | After `signOut`, or when the server ended the login, for example because the user was blocked |
| `TOKEN_REFRESHED` | After new tokens. You rarely need it |

`onChange` returns a function that stops it. `isSignedIn` only looks at what is stored. The next call that contacts the server finds out whether the login is still good.

## What the user may do

```ts
const { roles, tables } = await sb.auth.getPermissions()
const orders = tables.find((t) => t.name === 'Orders')
const canEdit = orders !== undefined && orders.write !== 'none' // 'all', 'own' or 'none'
```

Use it to show or hide buttons. It protects nothing by itself: the server checks the rules on every call.

## Passwords and profile

```ts
await sb.auth.updateProfile({ firstName: 'Asha' }) // the email can't be changed
const { signedIn } = await sb.auth.changePassword({ currentPassword, newPassword })
```

`changePassword` signs the user out on every other device. When `signedIn` is false, they must sign in again here too.

For "Forgot password?", send an email with a link:

```ts
await sb.auth.resetPassword({ email, redirectUrl: 'https://myapp.com/callback' })
```

The answer is the same whether or not the account exists. So tell the user: "If this email has an account, we sent a link."

## The page that email links open

The link adds `token` and `type` to the address of your `redirectUrl`. One page can handle all three kinds:

| `type` | The user | Call |
|---|---|---|
| `verification` | signed up | `verifyEmail(token)` |
| `password-reset` | forgot the password | `setPassword({ token, newPassword })` |
| `invite` | was invited by you | `setPassword({ token, newPassword })` |

```ts
const params = new URLSearchParams(location.search)
const token = params.get('token') ?? ''

if (params.get('type') === 'verification') {
  await sb.auth.verifyEmail(token)
} else {
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const newPassword = String(new FormData(form).get('password'))
    await sb.auth.setPassword({ token, newPassword })
  })
}
```

- A token works once. A used or old one gives `invalid_one_time_token`: offer a new email with `resendVerification` or `resetPassword`.
- The user isn't signed in afterwards. Send them to your login form.

## Stay signed in

The access token is only in memory, and the SDK renews it when needed. What is stored is the refresh token:

| Storage | The login lasts | How |
|---|---|---|
| `sessionStorage` | Until the tab is closed | The default in browsers |
| `localStorage` | Until the user signs out or the server ends the login, in all tabs | `webStorage(localStorage)` |
| Memory | Until the page or program ends | `memoryStorage()`, the default elsewhere |
| Your own | Up to you | An object with `get`, `set` and `remove` |

```ts
import { createClient, webStorage } from '@serenibase/js'

const sb = createClient({ url, key, auth: { storage: webStorage(localStorage) } })
```

> **`localStorage` has a price.** A harmful script on your page can find the login there, also days later. Use it only if people must stay signed in.

Your own storage may be asynchronous, like the secure storage of a phone:

```ts
import { createClient, type SessionStorage } from '@serenibase/js'

const storage: SessionStorage = {
  get: (name) => secureStore.read(name),
  set: (name, value) => secureStore.write(name, value),
  remove: (name) => secureStore.erase(name),
}
const sb = createClient({ url, key, auth: { storage } })
```

## Errors to handle

| Code | What to do |
|---|---|
| `invalid_credentials` | Say that the email or password is wrong, and offer "Forgot password?" |
| `account_setup_incomplete` | The email isn't confirmed yet. Offer `resendVerification` |
| `user_disabled`, `account_disabled` | The user is blocked. Only an owner can unblock them |
| `app_access_required` | The user has no access to this app. An owner gives it in **App users** |
| `user_exists` | Offer to sign in, or "Forgot password?" |
| `password_policy_violation` | Show the message: it names the rule |
| `signup_disabled` | Hide the sign-up form |
| `redirect_not_allowed`, `no_redirect_address` | Save the address in **Login settings** |
