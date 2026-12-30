# Read records

`sb.table(name)` is a query of all records of a table. Add conditions, then call `list`, `first`, `iterate` or `aggregate`.

```ts
const page = await sb.table('Orders')
  .where('Status', 'eq', 'Open')
  .where('Price', 'gte', 100)
  .sort('-created_at')
  .limit(20)
  .list()

for (const order of page.data) console.log(order.id, order.fields.Name)
```

A query never changes: each method returns a **new** query. So you can keep one and build on it.

```ts
const open = sb.table('Orders').where('Status', 'eq', 'Open')
const newest = await open.sort('-created_at').limit(5).list()
const large = await open.where('Price', 'gt', 1000).list() // open itself is still the same
```

## What a record looks like

| Property | What it is |
|---|---|
| `id` | The record's ID. Use it as you received it, and never build or change one |
| `fields` | The values, by field name (or by ID with `keys: 'id'`) |
| `created_at`, `updated_at` | Times in UTC, as text. Don't turn `updated_at` into a `Date` if you use it for [`ifUpdatedAt`](writing.md#dont-overwrite-someone-elses-change) |
| `created_by`, `updated_by` | `{ id, type }`, or `null` for older records |
| `owner` | The app user who owns the record. Only with a secret key |
| `key` | The primary key fields, for tables with a key of their own |

## One record

```ts
const order = await sb.table('Orders').get('rec_0190f1a2b3c4')
const latest = await sb.table('Orders').sort('-created_at').first() // null when there is none
```

`get` throws `not_found` when the record doesn't exist or the user may not see it.

If a table has a primary key of its own, you can also name the key fields:

```ts
const product = await sb.table('Products').get({ SKU: 'A1', Region: 'EU' })
```

## Filter

Repeat `where` for "and": all conditions must be true.

| Operator | Finds | Value |
|---|---|---|
| `eq`, `neq` | equal, not equal | text, number, `true` or `false` |
| `gt`, `gte`, `lt`, `lte` | greater or less than, with `e` also equal | number, date or text |
| `in` | one of several | a list, 100 values at most |
| `contains` | part of a text, ignoring case; or a link to this record ID | text |
| `is_null` | empty fields | nothing, or `false` for fields that have a value |

```ts
const orders = sb.table('Orders')
await orders.where('Status', 'in', ['Open', 'Paid']).list()
await orders.where('Notes', 'is_null').list()
await orders.where('Notes', 'is_null', false).list() // has notes
await orders.where('Order date', 'gte', '2026-11-01').list()
await orders.where('Customer', 'contains', 'rec_0190f1a2b3c4').list() // linked to this customer
await orders.where('Customer.Country', 'eq', 'India').list() // a field of the linked record
```

For "or" and "not", give a group. `match` is `all`, `any` or `none`, and groups can hold groups, up to 5 deep.

```ts
// Price of 100 or more, and (open, or without a customer), and not paid
const page = await sb.table('Orders')
  .where('Price', 'gte', 100)
  .where({ match: 'any', conditions: [
    { field: 'Status', op: 'eq', value: 'Open' },
    { field: 'Customer', op: 'is_null' },
  ] })
  .where({ match: 'none', conditions: [{ field: 'Paid', value: true }] })
  .list()
```

A `where` without a value throws a `TypeError`, so a forgotten variable never lists everything.

## Search

Finds records where every word is in some text field, ignoring case. At most 200 characters and 10 words.

```ts
const found = await sb.table('Orders').search('acme corp').list()
```

## Sort and select

```ts
const page = await sb.table('Orders')
  .sort('-Price', 'Name') // up to 5 fields; "-" sorts from high to low
  .select('Name', 'Price') // only these fields
  .list()
```

Calling `sort`, `select` or `expand` again replaces the earlier list.

## Linked records

A link field holds a list with the `id` of each linked record. `expand` adds their fields:

```ts
const page = await sb.table('Orders').expand('Customer', 'Customer.Company').list()
page.data[0]?.fields.Customer[0]?.fields.Name
```

At most 2 levels and 5 link fields. The user needs the right to read the linked table too.

## Pages

A page holds 50 records unless you give a `limit`, 200 at most. There are no page numbers: each page knows how to get the next one.

```ts
const page = await sb.table('Orders').limit(50).count().list()
page.total // all matching records, because of count()
page.hasMore
const next = await page.next() // null after the last page
```

For a "Load more" button that must survive a reload, keep the cursor and use the same query again:

```ts
const query = sb.table('Orders').sort('-created_at').limit(20)
const first = await query.list()
const second = await query.cursor(first.nextCursor).list()
```

To go through every record, let the SDK read the pages:

```ts
for await (const order of sb.table('Orders').where('Status', 'eq', 'Open').iterate()) {
  console.log(order.fields.Name)
}
```

> **Tip:** when you copy a whole table that people are working in, leave out `sort`. A record whose sort value changes meanwhile could be read twice or missed.

## Totals and groups

`aggregate` counts and adds up on the server, so you don't have to read the records.

```ts
const { data, hasMore } = await sb.table('Orders')
  .where('Status', 'neq', 'Cancelled')
  .aggregate({
    metrics: [{ op: 'count' }, { op: 'sum', field: 'Price', as: 'revenue' }],
    groupBy: ['Status', { field: 'Order date', by: 'month' }],
    sort: '-revenue',
    limit: 20,
  })

for (const { group, values } of data) console.log(group.Status, values.count, values.revenue)
```

| Option | What it takes |
|---|---|
| `metrics` | 1 to 10 of `count`, `count_distinct`, `sum`, `avg`, `min`, `max`. `as` names the value |
| `groupBy` | Up to 3 fields. Dates take `by`: `day`, `week`, `month` or `year` |
| `timezone` | Where a day begins, such as `Asia/Kolkata`. `UTC` when left out |
| `sort` | Names of metrics and groups, with `-` for high to low |
| `limit` | Groups to return: 100 when left out, 1000 at most |

- **When `hasMore` is true, groups were left out.** There is no next page: raise `limit` or narrow the filter.
- Without `groupBy` you get one row, also when nothing matches.
- `aggregate` uses only `where` and `search` of the query. Give `sort` and `limit` in its options.

## New and changed records

There are no live updates yet. Ask from time to time for what changed, with the newest `updated_at` you have:

```ts
const changed = await sb.table('Orders')
  .where('updated_at', 'gte', lastSeen)
  .sort('updated_at')
  .limit(200)
  .list()
```

Skip records you already have with that same time. Deleted records don't show up this way, so load the full list now and then.
