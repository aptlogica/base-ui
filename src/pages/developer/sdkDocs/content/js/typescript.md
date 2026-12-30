# TypeScript

The types come with the package. Without a description of your base, any table and any field is accepted, and values have the type `any`.

## Describe your tables

Give `createClient` a type, and the names of tables and fields are checked while you write.

```ts
import { createClient } from '@serenibase/js'

interface MyBase {
  Orders: {
    fields: { Name: string; Price: number | null; Customer: { id: string }[] } // as you read it
    create: { Name: string; Price?: number | null; Customer?: string[] } // as you write it
  }
  Notes: { fields: { Text: string } }
}

const sb = createClient<MyBase>({ url, key })

const order = await sb.table('Orders').get(orderId)
order.fields.Price // number | null
await sb.table('Orders').create({ Name: 'Asha' }) // Name is required, Customer is a list of IDs
```

| Part | Used for | When left out |
|---|---|---|
| `fields` | Reading | required |
| `create` | `create`, `createMany` | `fields`, all optional |
| `update` | `update`, `updateMany` | `create`, all optional |

Reading and writing differ because links are read as objects and written as IDs.

- An empty field is `null`, so add `| null` to fields that can be empty.
- Use `interface` or `type`, both work.
- These types are your description. The SDK doesn't compare them with the base while your app runs.

## One table by ID

```ts
interface Order { Name: string; Price: number | null }
const order = await sb.table<Order>('tbl_7c1e0a4f9b2d').get(orderId)
```

## Useful types

| Type | What it is |
|---|---|
| `SereniClient` | What `createClient` returns |
| `BaseRecord<F>` | A record with the fields `F` |
| `Page<T>` | A page of a list |
| `Where`, `Condition`, `ConditionGroup` | A filter, to build one in your own code |
| `Table`, `Query` | A table, and a query of it |
| `Tokens`, `UserInfo`, `Permissions`, `AuthEvent` | Login |
| `StoredFile`, `FileBody` | Files |
| `ErrorCode` | All known codes, and any new one |
| `ClientOptions`, `CallOptions`, `SessionStorage` | Options |

```ts
import type { BaseRecord, Where } from '@serenibase/js'

const filters: Where[] = [{ field: 'Status', op: 'in', value: ['Open', 'Paid'] }]
if (minimum) filters.push({ field: 'Price', op: 'gte', value: minimum })

const page = await sb.table('Orders').where({ match: 'all', conditions: filters }).list()
const names = page.data.map((order: BaseRecord) => order.fields.Name)
```
