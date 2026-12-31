# App users

`sb.admin.users` manages the people who use your app, from **your own server**. For example, give someone a role after they paid.

Before you start:

1. In the base's **Developer > Overview**, turn on **User management API**.
2. In **API keys**, make a secret key with **Can manage app users**.

```ts
const admin = createClient({ url, key: process.env.SERENIBASE_SECRET_KEY! })

const user = await admin.admin.users.create({ email: 'asha@example.com', invite: true, roles: ['editor'] })
await admin.admin.users.setRoles(user.id, ['editor', 'billing'])
```

> **Check who is asking.** A secret key is not limited by rules, so your server must decide who may do this. See [Who is calling?](server.md#who-is-calling)

## Add

Give a `password`, or `invite: true` to email the user a link to choose one. Without `roles` they get the default roles of the base.

`user_exists` means that the email has an account already, perhaps from another base of the workspace. Give it a role here with `setRoles`.

## Find

```ts
const page = await admin.admin.users.list({ search: 'asha', status: 'active', limit: 50 })
for await (const user of admin.admin.users.iterate({ status: 'pending' })) console.log(user.email)
const one = await admin.admin.users.get(userId)
```

`status` is `active`, `pending` or `blocked`. A page can be empty while `hasMore` is true, so use `iterate` to get everyone.

## Change roles

`setRoles` takes the **whole** list. Roles you leave out are removed.

```ts
const { roles } = await admin.admin.users.get(userId)
await admin.admin.users.setRoles(userId, [...roles, 'editor']) // add one
await admin.admin.users.setRoles(userId, []) // take away access to this base
```

## Block

```ts
await admin.admin.users.block(userId)
await admin.admin.users.unblock(userId)
```

> **This works on every base of the workspace**, not only this one. To take away access to one base, use `setRoles(userId, [])`.

A pending user can't be blocked: that gives `conflict`.

## Let a role do it, without a server

In **Developer > Roles & rules**, open **Management** and turn on **User management** for a role. Its users can then call `sb.admin.users` in your app, with the public key. **User management API** must be on.

```ts
await sb.admin.users.create({ email: 'asha@example.com', invite: true, roles: ['editor'] })
```

The answer of `sb.auth.getPermissions()` has `manage_users: true` for them, to show or hide your page.

They get `forbidden` when they:

- send a `password` instead of `invite: true`
- change their own roles, or block themselves
- give or take a role that allows more than their own, or block a user who has one
- block a user who also has a role on another base
