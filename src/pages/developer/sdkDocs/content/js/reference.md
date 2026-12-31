# Method reference

Every method of the SDK. All of them return a promise, except where the table says otherwise. Every call to the server also takes `{ signal, timeoutMs }` as its last argument, except `refresh`.

## Client

| Method | Returns |
|---|---|
| `createClient(options)` | A `SereniClient`, at once. [Options](client.md#all-options) |
| `sb.table(name, { keys }?)` | A `Table`, at once |
| `sb.request(method, path, { query, body, idempotencyKey }?)` | `{ data, meta }` |
| `sb.baseId` | The ID of the base |

## Queries: `sb.table(name)`

These return a new query, at once:

| Method | What it does |
|---|---|
| `where(field, op, value)` | Adds a condition |
| `where({ match, conditions })` | Adds a group: `all`, `any` or `none` |
| `search(text)` | Records with every word in some text field |
| `sort(...fields)` | Up to 5 fields, `-` for high to low |
| `select(...fields)` | Only these fields |
| `expand(...fields)` | Adds the fields of linked records |
| `limit(count)` | Records on a page, 200 at most |
| `cursor(cursor)` | Continues after an earlier page |
| `count()` | Also counts all matching records |

These run it:

| Method | Returns |
|---|---|
| `list()` | A `Page`: `data`, `hasMore`, `nextCursor`, `total`, `limit`, `requestId`, `next()` |
| `first()` | The first record, or `null` |
| `iterate()` | Every record, for `for await`. Not a promise |
| `aggregate({ metrics, groupBy, timezone, sort, limit })` | `{ data, hasMore, limit, requestId }` |

## Records: `sb.table(name)`

`record` is an ID, or an object with the fields of the primary key.

| Method | Returns |
|---|---|
| `get(record, { expand }?)` | The record |
| `create(fields, { owner, idempotencyKey }?)` | The new record |
| `createMany(list, { owner, idempotencyKey }?)` | The new records. 100 at most, all or none |
| `update(record, fields, { ifUpdatedAt, owner }?)` | The changed record |
| `updateMany([{ id or key, fields, ifUpdatedAt, owner }])` | The changed records. 100 at most, all or none |
| `delete(record)` | `{ id, deleted }` |
| `deleteMany(records, { idempotencyKey }?)` | A list of `{ id, deleted }`. 100 at most, all or none |
| `appendFiles(record, field, files)` | The changed record |
| `increment(amount)` | A value for `update`. Import it from the package. At once |

## Tables: `sb.tables`

| Method | Returns |
|---|---|
| `list()` | `{ id, name }` of each table the caller may read |
| `get(table)` | The table with its `fields` |
| `columns(table)` | Every column, the primary key and the constraints |

## Login: `sb.auth`

| Method | Returns |
|---|---|
| `signUp({ email, password, firstName, lastName, redirectUrl, attributes })` | The new user |
| `signIn({ email, password })` | The tokens. The client keeps them too |
| `signOut()` | Nothing. The login is forgotten here even when the server can't be reached |
| `isSignedIn()` | `true` or `false`. Asks only the storage, not the server |
| `refresh()` | `false` when the login has ended. Normally automatic |
| `getUser(accessToken?)` | The signed-in user, or the user of that token. The ID is `sub` |
| `getPermissions()` | `user_id`, `roles`, `tables` and `folders`. Public key only |
| `getSignUpForm()` | The `fields` and `attributes` that sign-up takes |
| `updateProfile({ firstName, lastName, attributes })` | The user |
| `changePassword({ currentPassword, newPassword })` | `{ signedIn }` |
| `resetPassword({ email, redirectUrl })` | Nothing. Sends an email |
| `setPassword({ token, newPassword })` | Nothing |
| `verifyEmail(token)` | The confirmed user |
| `resendVerification({ email, redirectUrl })` | Nothing. Sends an email |
| `onChange(callback)` | A function that stops it, at once |

`memoryStorage()` and `webStorage(storage)` make a value for the option `auth.storage`.

## Files: `sb.storage.from(folder)`

| Method | Returns |
|---|---|
| `upload(path, file, { onProgress }?)` | The stored file. Replaces a file at that path |
| `download(path)` | A `Blob` |
| `getUrl(path)` | The stored file with its `url` |
| `list({ prefix, limit, cursor, link }?)` | A `Page` of files |
| `iterate({ prefix, limit, link }?)` | Every file, for `for await`. Not a promise |
| `delete(path)` | `{ path, deleted }` |

## App users: `sb.admin.users`

With **User management API** on, and a secret key or a [role that can manage app users](app-users.md#let-a-role-do-it-without-a-server).

| Method | Returns |
|---|---|
| `list({ search, status, limit, cursor }?)` | A `Page` of users. 100 at most |
| `iterate({ search, status }?)` | Every user, for `for await`. Not a promise |
| `get(userId)` | The user |
| `create({ email, password, invite, firstName, lastName, attributes, roles })` | The user, and `email_status` for an invite |
| `setRoles(userId, roles)` | The user. This is the whole list of roles |
| `block(userId)`, `unblock(userId)` | The user. **For every base of the workspace** |

## Tables and columns: `sb.admin.schema`

With **Base management API** on, and a secret key or a [role that can manage the base](schema.md#let-a-role-do-it-without-a-server).

| Method | Returns |
|---|---|
| `createTable({ name, description, columns })` | The table |
| `updateTable(table, { name, description })` | The table |
| `deleteTable(table, { force }?)` | `{ id, deleted }`. **Deletes its records too** |
| `createColumn(table, { title, uidt, meta, constraints })` | The column |
| `updateColumn(table, column, { title, uidt, meta, constraints, emptyFirst })` | The column |
| `previewColumn(table, column, { uidt })` | What a type change would do |
| `reorderColumn(table, { column, before or after })` | The columns in their new order |
| `deleteColumn(table, column, { force }?)` | `{ id, deleted }`. **Deletes its values too** |
| `listConstraints(table, { type }?)` | The constraints |
| `createConstraint(table, { title, type, columns, check })` | The constraint |
| `checkConstraint(table, { type, columns, check })` | `{ valid, message, violations }` |
| `updateConstraint(table, constraint, input)` | The constraint |
| `deleteConstraint(table, constraint)` | `{ id, deleted }` |
| `getPrimaryKey(table)` | `{ columns, candidates }` |
| `setPrimaryKey(table, columns)` | The same. **Changes the `id` of every record** |

## Errors

`SereniError`, `AuthError`, `ForbiddenError`, `ConflictError`, `ValidationError`, `RateLimitError` and `NetworkError`: see [Errors and retries](errors.md). `VERSION` is the version of the package.
