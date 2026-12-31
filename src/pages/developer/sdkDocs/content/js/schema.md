# Tables and columns

`sb.admin.schema` creates and changes tables from **your own server**, for example to set up a new base.

Before you start:

1. In the base's **Developer > Overview**, turn on **Base management API**.
2. In **API keys**, make a secret key that may change the schema.

```ts
const { schema } = admin.admin

await schema.createTable({
  name: 'Products',
  columns: [
    { title: 'SKU', uidt: 'text', constraints: { unique: true } },
    { title: 'Price', uidt: 'currency' },
    { title: 'Stock', uidt: 'number' },
    { title: 'Status', uidt: 'select', meta: { options: ['Draft', 'Live'] } },
  ],
})
```

Tables, columns and constraints go by name or ID.

## Let a role do it, without a server

In **Developer > Roles & rules**, open **Management** and turn on **Base management** for a role. Its users can then call `sb.admin.schema` in your app, with the public key. **Base management API** must be on.

The answer of `sb.auth.getPermissions()` has `manage_base: true` for them, to show or hide your page.

> **They can delete any table with its records.** They can also add a lookup field that shows values of a table their rules don't open. Give this only to people you trust with the whole base.

It opens no records: those need a rule for the table. A table they create has none, so set its rules in Roles & rules.

## Column types

`uidt` names the type when you make a column. Some have another name when you read the fields with `sb.tables.get`.

| `uidt` | Shown as `type` | Settings in `meta` |
|---|---|---|
| `text` | `text` | |
| `longText` | `long_text` | |
| `number` | `number` | |
| `decimal` | `decimal` | `precision`: decimal places |
| `currency`, `percent` | the same | |
| `rating` | `rating` | `ratingMax`, 5 when left out |
| `boolean` | `checkbox` | |
| `date` | `date` | |
| `datetime` | `date_time` | |
| `time`, `duration`, `year` | the same | |
| `email` | `email` | `emailValid`, `true` when left out |
| `phoneNumber` | `phone_number` | `phoneValid`, `true` when left out |
| `url` | `url` | `urlValid`, `false` when left out |
| `select` | `single_select` | `options`: the choices |
| `multiSelect` | `multi_select` | `options`: the choices |
| `json` | `json` | |
| `uuid` | `uuid` | `id_generation: { mode: 'auto' }` to fill it by itself |
| `user` | `user` | `allowMultiple`, `userSource`: `serenibase`, `app` or `both` |
| `links` | `links` | `relation: { with, type }` |
| `lookup` | `lookup` | `link_column_id`, `lookup_column_id` |

A default value goes in `meta` too: `meta: { default: 'Draft' }`. It can't be combined with a unique or check constraint. Formula columns can only be made in SereniBase.

## Link two tables

```ts
await schema.createColumn('Orders', {
  title: 'Customer',
  uidt: 'links',
  meta: { relation: { with: 'Customers', type: 'has-many' } }, // or many-to-many, one-to-one
})
await schema.createColumn('Orders', {
  title: 'Customer email',
  uidt: 'lookup',
  meta: { link_column_id: 'Customer', lookup_column_id: 'Email' },
})
```

## Change a column

```ts
await schema.updateColumn('Products', 'Stock', { title: 'In stock' })
await schema.reorderColumn('Products', { column: 'In stock', after: 'SKU' })
```

A new type can lose values that don't fit. `previewColumn` says what would happen and changes nothing:

```ts
const preview = await schema.previewColumn('Products', 'SKU', { uidt: 'number' })
console.log(preview.filled_values, preview.values_lost)
await schema.updateColumn('Products', 'SKU', { uidt: 'number' })
```

## Constraints

```ts
// Stock can never go below zero, however many people order at once
await schema.createConstraint('Products', {
  title: 'Stock not negative',
  type: 'check',
  check: { where: { all: [{ column: 'Stock', op: 'gte', value: 0 }] } },
})
await schema.createConstraint('Products', { title: 'One SKU', type: 'unique', columns: ['SKU'] })
```

Records that are there now must pass, or the constraint is refused. `checkConstraint` tells you beforehand, with `valid` and `violations`.

A check is a group with exactly one of `all`, `any` or `none`. Its operators are those of a filter, and also `starts_with`, `ends_with`, `is_not_null` and `not_empty`.

## Primary key

```ts
const { candidates } = await schema.getPrimaryKey('Products')
await schema.setPrimaryKey('Products', ['SKU'])
```

> **This changes the `id` of every record in the table.** IDs that you saved elsewhere stop working. It is refused while the table has link fields.

## Delete

```ts
await schema.deleteColumn('Products', 'Status', { force: true })
await schema.deleteTable('Products')
```

> **The data is gone too**: the values of the column, or all records of the table.

Without `force`, a column that holds data is refused with `conflict`, and a table that others link to with `in_use`.

## Limits

- Only one change runs at a time in a base. The next one waits, and gets `unavailable` after 30 seconds.
- A base holds up to 200 tables, and a table up to 200 fields.
- System columns, such as the created time, can't be changed: `system_column`.
