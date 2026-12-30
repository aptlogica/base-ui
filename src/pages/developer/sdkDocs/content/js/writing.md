# Write records

```ts
const orders = sb.table('Orders')

const order = await orders.create({ Name: 'Asha', Price: 499 })
await orders.update(order.id, { Price: 549 }) // only the fields you send change
await orders.delete(order.id)
```

`create` and `update` return the saved record. Unknown fields and wrong types are refused with `validation_failed`, and nothing is saved.

## Values

| Field | You read | You send |
|---|---|---|
| Text, email, link, phone | `'text'` | the same |
| Number, decimal, currency, percent, rating, year | a number | the same |
| Date | `'2026-11-03'` | the same |
| Date and time | `'2026-11-03T10:15:00Z'`, always UTC | any time zone |
| Time | `'14:15'` | the same |
| Duration | whole minutes | the same |
| Checkbox | `true`, `false`, or `null` when it was never set | `true` or `false` |
| Single select | the option's name | an existing option |
| Multi select | a list of option names | existing options |
| JSON | any JSON value | the same |
| Links | a list of objects with `id` | a list of record IDs, or those objects |
| Attachment | a list of files | see [Files](files.md#attach-files-to-a-record) |
| User | `{ id, type, name }`, or a list of them | the user's ID, or a list |
| Lookup, created and modified | inside its link, or text | can't be written |

Send `null` to empty a field.

> **A list is replaced as a whole.** If an order has two customers and you send one, the other link is removed. The same is true for multi select and attachment fields.

```ts
const customer = await sb.table('Customers').create({ Name: 'Acme' })
await sb.table('Orders').create({ Name: 'Order 1043', Customer: [customer.id] })
```

## Many at once

Up to 100 records in one call. **All are saved, or none.**

```ts
const [a, b] = await sb.table('Orders').createMany([{ Name: 'A' }, { Name: 'B' }])

await sb.table('Orders').updateMany([
  { id: a!.id, fields: { Price: 10 } },
  { id: b!.id, fields: { Price: 20 }, ifUpdatedAt: b!.updated_at },
])

await sb.table('Orders').deleteMany([a!.id, b!.id])
```

For more than 100, send them in parts:

```ts
for (let i = 0; i < rows.length; i += 100) {
  await sb.table('Orders').createMany(rows.slice(i, i + 100))
}
```

When a bulk call is refused, `details` of the error says which record is wrong, by its `index`.

## Counters

Two people who read a stock of 5 and both save 4 have sold two items and lost one. Send the change instead of the new number:

```ts
import { increment } from '@serenibase/js'

await sb.table('Products').update(productId, { Stock: increment(-1) })
```

It works in `update` and `updateMany`, on number, decimal, currency and percent fields. An empty field counts as 0. To never go below zero, add a [check](schema.md#constraints) to the column.

## Don't overwrite someone else's change

Give the `updated_at` you read. If someone saved the record since, nothing is saved and you get `record_changed`.

```ts
import { SereniError } from '@serenibase/js'

const order = await sb.table('Orders').get(orderId)
try {
  await sb.table('Orders').update(orderId, { Name: 'New name' }, { ifUpdatedAt: order.updated_at })
} catch (error) {
  if (error instanceof SereniError && error.code === 'record_changed') {
    // read the record again, show what changed, and let the user save again
  } else throw error
}
```

## Who owns a record

A record that a signed-in user creates belongs to that user. Rules with **own rows** use this. With a secret key you choose the owner yourself:

```ts
const orders = admin.table('Orders')
const order = await orders.create({ Name: 'A' }, { owner: ashaId })
await orders.createMany([{ Name: 'B' }, { Name: 'C' }], { owner: ashaId }) // one owner for all
await orders.createMany([{ Name: 'D' }, { Name: 'E' }], { owner: [ashaId, benId] }) // or one for each
await orders.updateMany([{ id: order.id, owner: benId }]) // change only the owner
```

`null` means that nobody owns the record. With a public key, `owner` is refused.

> **A write rule covers the whole record.** Whoever may write a record may write every field of it, such as a price or a `paid` box. Keep fields that users must not change in a table of their own, or change them only from your server.

## Repeated calls

If the connection drops while creating or deleting many, the SDK repeats the request without saving twice. It sends an idempotency key to make that possible. To have the same protection when **your** program runs again, give your own key:

```ts
await sb.table('Orders').create({ Name: 'Order 1042' }, { idempotencyKey: 'import-2026-12-30-1042' })
```

The same key with the same values returns the first result for 24 hours.

`update` and `delete` have no such key, so the SDK never repeats them after a lost answer: see [When the result is unknown](errors.md#when-the-result-is-unknown).

## Create or update

There is no single call for that. Look the record up first:

```ts
const existing = await sb.table('Products').where('SKU', 'eq', 'A1').first()
if (existing) await sb.table('Products').update(existing.id, { Price: 5 })
else await sb.table('Products').create({ SKU: 'A1', Price: 5 })
```

If two programs may do this at the same time, add a unique constraint on the field. The second one is then refused instead of saved twice.
