# Errors and retries

Every call that the server refuses, or that gets no answer, throws a `SereniError`.

```ts
import { SereniError } from '@serenibase/js'

try {
  await sb.table('Orders').create({ Price: 'abc' })
} catch (error) {
  if (!(error instanceof SereniError)) throw error
  error.code // 'validation_failed'
  error.status // 422; 0 when no answer came
  error.message // for you, in English
  error.details // [{ field: 'Price', issue: 'must be a number' }]
  error.requestId // look it up in Developer > Logs & usage
}
```

Choose the text for your users by `code`. Codes stay the same, while messages can change.

## Classes

| Class | Status | Meaning |
|---|---|---|
| `AuthError` | 401 | The key, login or password isn't valid |
| `ForbiddenError` | 403 | The key or the rules don't allow it |
| `ConflictError` | 409 | For example `record_changed` or `user_exists` |
| `ValidationError` | 422 | `details` says which fields are wrong |
| `RateLimitError` | 429 | Too many requests. `retryAfter` says how many seconds to wait |
| `NetworkError` | 0 | No complete answer. See `resultUnknown` below |

All of them are `SereniError`s too. Mistakes in your own code, such as a `where` without a value, throw a `TypeError` before anything is sent.

## Common codes

| Code | What to do |
|---|---|
| `validation_failed` | Show `details` next to the fields. Nothing was saved |
| `forbidden` | Check the rule in **Roles & rules**. The log of the request names the missing one |
| `not_found` | The table or record doesn't exist, or the API of the base is off |
| `unauthorized` | The API key is wrong, or belongs to another base |
| `invalid_token` | The login can't be renewed. Ask the user to sign in |
| `session_revoked`, `token_revoked` | The login is over. `onChange` also gets `SIGNED_OUT` |
| `record_changed` | Someone saved the record first. Read it again |
| `rate_limited` | Wait `retryAfter` seconds |
| `query_timeout` | A read took over 10 seconds. Narrow the filter or ask for a smaller page |
| `payload_too_large` | More than 100 records, or a file that is too large |
| `feature_disabled` | Turn on the feature in **Developer > Overview** |
| `network_error`, `timeout` | No answer. Check the address and the connection |
| `invalid_response` | The answer didn't come from SereniBase. Check `url` |

The codes of sign-up and sign-in are in [Sign users in](auth.md#errors-to-handle). A new version of the server can send new codes, so always handle the ones you don't know.

## Show errors in a form

```ts
import { ValidationError } from '@serenibase/js'

try {
  await sb.table('Orders').create(values)
} catch (error) {
  if (!(error instanceof ValidationError)) throw error
  for (const { field, issue } of error.details ?? []) showProblem(field, issue)
}
```

After a bulk call, each entry also has the `index` of the record.

## What is repeated for you

The SDK repeats a request up to `maxRetries` times, and only when it can't save something twice.

| What happened | Repeated |
|---|---|
| No answer to a read | Yes |
| No answer to `create`, `createMany`, `deleteMany`, or a new table, column or constraint | Yes, with the same idempotency key |
| No answer to any other write, such as `update`, `delete` or an upload | No |
| `rate_limited`, or `unavailable` | Yes, if the wait is 10 seconds or less |
| `schema_changed` | Once |
| Anything else that the server refused | No |

An expired access token is renewed, and the request is then sent once more.

## When the result is unknown

If the connection drops during a write, nobody can tell whether it was saved. The error is then a `NetworkError` with `resultUnknown: true`. Check before you send the change again:

```ts
import { NetworkError } from '@serenibase/js'

try {
  await sb.table('Orders').update(orderId, { Status: 'Paid' })
} catch (error) {
  if (!(error instanceof NetworkError && error.resultUnknown)) throw error
  const order = await sb.table('Orders').get(orderId)
  if (order.fields.Status !== 'Paid') throw error
}
```

## Stop a call

A call that you stop with a `signal` throws the reason of that signal, not a `SereniError`. A write that was already sent may still be saved.
