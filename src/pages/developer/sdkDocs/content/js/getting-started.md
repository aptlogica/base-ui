# Getting started

From nothing to a page where someone signs in, sees records and adds one. You need Node.js 20 or newer.

## 1. Set up SereniBase

1. In the workspace, open **Developer > Overview** and turn on app login.
2. In the base, open **Developer > Overview**, turn on the API and copy the **Base URL**.
3. In **API keys**, make a **public** key.
4. In the workspace's **Roles & rules**, let **Authenticated** read and write one of your tables.
5. In **App users**, add a user with a password.

## 2. Install

```sh
npm install @serenibase/js
```

> **Not on npm yet.** Until the first release, build the package from its repository: run `npm install` and `npm run build` there, then `npm install <path to the repository>/packages/js` in your project.

Both ways of importing work:

```ts
import { createClient } from '@serenibase/js'
```

```js
// CommonJS
const { createClient } = require('@serenibase/js')
```

## 3. Make a project

```sh
npm create vite@latest my-app -- --template vanilla
cd my-app
npm install @serenibase/js
```

Put this in `index.html`, inside `<body>`:

```html
<form id="login">
  <input name="email" type="email" placeholder="Email" required />
  <input name="password" type="password" placeholder="Password" required />
  <button>Sign in</button>
</form>
<form id="add" hidden><input name="text" required /><button>Add</button></form>
<ul id="list"></ul>
<p id="message" role="alert"></p>
<script type="module" src="/src/main.js"></script>
```

Put this in `src/main.js`, and change the four values at the top to yours:

```js
import { createClient } from '@serenibase/js'

const sb = createClient({
  url: 'https://api.example.com/api/v1/bs_8f3k2m9qx7', // the Base URL
  key: 'pk_live_...', // the public key
})
const TABLE = 'Notes' // a table of yours
const FIELD = 'Text' // a text field in it

const $ = (id) => document.getElementById(id)

async function show() {
  const signedIn = await sb.auth.isSignedIn()
  $('login').hidden = signedIn
  $('add').hidden = !signedIn
  if (!signedIn) return
  const { data } = await sb.table(TABLE).sort('-created_at').limit(20).list()
  $('list').replaceChildren(...data.map((record) => {
    const item = document.createElement('li')
    item.textContent = record.fields[FIELD] // textContent, never innerHTML
    return item
  }))
}

const run = (work) => work().then(show).catch((e) => { $('message').textContent = `${e.message} (${e.code})` })

$('login').onsubmit = (event) => {
  event.preventDefault()
  run(() => sb.auth.signIn(Object.fromEntries(new FormData(event.target))))
}
$('add').onsubmit = (event) => {
  event.preventDefault()
  run(() => sb.table(TABLE).create({ [FIELD]: new FormData(event.target).get('text') }))
}
run(async () => {})
```

## 4. Run it

Run `npm run dev`, open the address it shows, and sign in as your user.

| You see | Do this |
|---|---|
| `forbidden` | The rule is missing, app login is off, or your address isn't in **Allowed origins**. **Logs & usage** says which |
| `not_found` | The API of the base is off, or the table has another name. Upper and lower case count |
| `unauthorized` | The key is wrong, or belongs to another base |
| `network_error` | The address is wrong, or the server isn't running |

More problems and answers are in [Troubleshooting](troubleshooting.md).

## On a server

With a secret key you don't need rules or a signed-in user. Save this as `orders.mjs`:

```ts
import { createClient } from '@serenibase/js'

const sb = createClient({
  url: process.env.SERENIBASE_URL!,
  key: process.env.SERENIBASE_SECRET_KEY!, // sk_live_..., never in your code or Git
})

const page = await sb.table('Orders').limit(5).list()
for (const order of page.data) console.log(order.id, order.fields)
```

In plain JavaScript, leave out the two `!`. More about this in [On a server](server.md).

## Next

- [Client](client.md): every option of `createClient`
- [Read records](reading.md) and [Write records](writing.md)
- [Sign users in](auth.md): sign-up, passwords and email links
- [React and other frameworks](frameworks.md)
