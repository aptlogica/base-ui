// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// The code of Developer › Documentation › User guide, by topic key: how to use each feature from a frontend and
// from a backend. Plain fetch, so there is nothing to install. The samples of a topic build on the two helper
// files of "Connect a frontend" (serenibase.js) and "Connect a backend" (serenibase-server.js / .py).
// __BASE__ and __KEY__ become the base's address and public key; a secret key is never filled in.

import { STEP_GUIDE_CODE } from './stepGuidesCode';

export type CodeLanguage = 'js' | 'python' | 'bash' | 'html';

export interface GuideSample {
  /** The tab: where the code runs, or the language */
  label: string;
  language: CodeLanguage;
  text: string;
}

export interface GuideCode {
  title: string;
  /** What it does and where to put it. **bold** works */
  intro?: string;
  samples: GuideSample[];
}

const DEFAULT_BASE = 'https://your-serenibase-server/api/v1/bs_…';

/** Fills in the base's address and public key; without them the reader sees what to put there */
export const fillCode = (text: string, base = DEFAULT_BASE, publicKey = 'pk_live_…') =>
  text.replaceAll('__BASE__', base).replaceAll('__KEY__', publicKey);

const FRONTEND_HELPER = `// serenibase.js: the only file that knows the address, the key and the login
const BASE_URL = '__BASE__'
const PUBLIC_KEY = '__KEY__' // a public key (pk_), never a secret key

// The access token is only in memory. The refresh token stays until the tab is closed, so a reload keeps the login
let accessToken = null
let refreshToken = sessionStorage.getItem('refresh_token')
export const isLoggedIn = () => refreshToken !== null

function saveSession(tokens) {
  accessToken = tokens?.access_token ?? null
  refreshToken = tokens?.refresh_token ?? null
  if (refreshToken) sessionStorage.setItem('refresh_token', refreshToken)
  else sessionStorage.removeItem('refresh_token')
}

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000))

async function send(path, { method = 'GET', body, headers } = {}) {
  const isFile = body instanceof Blob
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(BASE_URL + path, {
      method,
      headers: {
        'X-Api-Key': PUBLIC_KEY,
        ...(accessToken && { Authorization: \`Bearer \${accessToken}\` }),
        ...(body && !isFile && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body && !isFile ? JSON.stringify(body) : body,
    })
    // Too many requests: wait as long as the server says, but don't let the user wait for more than 10 seconds
    const seconds = Number(res.headers.get('Retry-After') ?? 1)
    if (res.status !== 429 || attempt === 3 || seconds > 10) return res
    await wait(seconds)
  }
}

// An Error with status, code, details and requestId. A proxy can answer with a web page, so the answer may not be JSON
async function toError(res) {
  const answer = await res.json().catch(() => null)
  const error = answer?.error
  return Object.assign(new Error(error?.message ?? \`The server answered \${res.status}. Try again.\`), {
    status: res.status, code: error?.code ?? 'unknown', details: error?.details, requestId: answer?.meta?.request_id,
  })
}

// The access token is short-lived: get a new one, once, even when many requests need it together
let refreshing = null
function refresh() {
  refreshing ??= (async () => {
    accessToken = null
    const res = await send('/auth/refresh', { method: 'POST', body: { refresh_token: refreshToken } })
    if (res.ok) saveSession((await res.json()).data)
    else if (res.status < 429) saveSession(null) // the login has ended: ask the user to log in again
    else throw await toError(res) // the server is busy: the login stays
    return res.ok
  })().finally(() => { refreshing = null })
  return refreshing
}

// One request. Returns the response, or throws the Error of toError
export async function request(path, options) {
  if (refreshToken && !accessToken) await refresh() // after a reload
  let res = await send(path, options)
  if (res.status === 401 && accessToken) {
    const error = await toError(res.clone())
    if (error.code === 'invalid_token' && (await refresh())) res = await send(path, options)
  }
  if (!res.ok) throw await toError(res)
  return res
}

// The same, for answers in JSON: { data, meta }
export async function api(path, options) {
  const res = await request(path, options)
  return res.json().catch(() => { throw new Error('The answer was not JSON. Check the address in BASE_URL.') })
}

export async function login(email, password) {
  saveSession(null)
  const { data } = await api('/auth/login', { method: 'POST', body: { email, password } })
  saveSession(data)
}

// Logs the user out on every other device too, and keeps this one logged in
export async function changePassword(current_password, new_password) {
  const { data } = await api('/auth/change-password', { method: 'POST', body: { current_password, new_password } })
  saveSession(data)
}

export async function logout() {
  const refresh_token = refreshToken
  saveSession(null)
  if (refresh_token) await send('/auth/logout', { method: 'POST', body: { refresh_token } })
}`;

const FRONTEND_RECORDS = `import { api } from './serenibase.js'

// Read: open orders of 100 and up, newest first
const query = new URLSearchParams({
  'filter[Status]': 'Open',
  'filter[Price][gte]': '100',
  sort: '-created_at',
  limit: '20',
})
const page = await api(\`/tables/Orders/records?\${query}\`)
page.data.forEach((order) => console.log(order.id, order.fields.Name))

// The next page: the same request with the cursor of this one
if (page.meta.has_more) {
  query.set('cursor', page.meta.next_cursor)
  const next = await api(\`/tables/Orders/records?\${query}\`)
  console.log(next.data.length, 'more')
}

// Create, change and delete
const { data: order } = await api('/tables/Orders/records', {
  method: 'POST',
  body: { fields: { Name: 'Asha', Price: 499 } },
  headers: { 'Idempotency-Key': crypto.randomUUID() }, // send the same one again when you retry
})
await api(\`/tables/Orders/records/\${order.id}\`, { method: 'PATCH', body: { fields: { Price: 549 } } })
await api(\`/tables/Orders/records/\${order.id}\`, { method: 'DELETE' })`;

const REACT_LIST = `import { useEffect, useState } from 'react'
import { api } from './serenibase.js'

export function Orders() {
  const [orders, setOrders] = useState([])
  const [error, setError] = useState(null)

  useEffect(() => {
    let current = true
    api('/tables/Orders/records?limit=20')
      .then(({ data }) => current && setOrders(data))
      .catch((e) => current && setError(e))
    return () => { current = false }
  }, [])

  if (error) return <p role="alert">{error.message}</p>
  return (
    <ul>
      {orders.map((order) => <li key={order.id}>{order.fields.Name}</li>)}
    </ul>
  )
}`;

const NODE_HELPER = `// serenibase-server.js: Node.js 18 or newer. Run it on your server only
const BASE_URL = '__BASE__'
const SECRET_KEY = process.env.SERENIBASE_SECRET_KEY // sk_live_…, from your server's settings

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000))

export async function server(path, { method = 'GET', body, headers } = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(BASE_URL + path, {
      method,
      headers: {
        'X-Api-Key': SECRET_KEY,
        ...(body && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body && JSON.stringify(body),
    })
    // Too many requests: the server says how long to wait
    if (res.status === 429 && attempt < 4) {
      await wait(Number(res.headers.get('Retry-After') ?? 1))
      continue
    }
    // A proxy in between can answer with a web page instead of JSON
    const answer = await res.json().catch(() => null)
    if (!res.ok || !answer) {
      const { code = 'unknown', message = \`The server answered \${res.status}\`, details } = answer?.error ?? {}
      throw Object.assign(new Error(message), { status: res.status, code, details, requestId: answer?.meta?.request_id })
    }
    return answer // { data, meta }
  }
}

// Every record of a table, page by page
export async function* allRecords(table) {
  let cursor = null
  do {
    const query = new URLSearchParams({ limit: '200', ...(cursor && { cursor }) })
    const { data, meta } = await server(\`/tables/\${encodeURIComponent(table)}/records?\${query}\`)
    yield* data
    cursor = meta.next_cursor
  } while (cursor)
}`;

const PYTHON_HELPER = `# serenibase_server.py: needs "pip install requests". Run it on your server only
import os
import time
from urllib.parse import quote

import requests

BASE_URL = "__BASE__"
http = requests.Session()
http.headers["X-Api-Key"] = os.environ["SERENIBASE_SECRET_KEY"]  # sk_live_...


def server(method, path, **options):
    for attempt in range(4):
        res = http.request(method, BASE_URL + path, timeout=30, **options)
        if res.status_code != 429:
            break
        time.sleep(int(res.headers.get("Retry-After", "1")))  # too many requests
    try:
        answer = res.json()
    except ValueError:  # a proxy in between can answer with a web page
        raise RuntimeError(f"The server answered {res.status_code}, not JSON") from None
    if not res.ok:
        error = answer["error"]
        raise RuntimeError(f"{error['code']}: {error['message']} ({answer['meta']['request_id']})")
    return answer  # {"data": ..., "meta": ...}


def all_records(table):
    cursor = None
    while True:
        params = {"limit": 200, **({"cursor": cursor} if cursor else {})}
        answer = server("GET", f"/tables/{quote(table, safe='')}/records", params=params)
        yield from answer["data"]
        cursor = answer["meta"].get("next_cursor")
        if not cursor:
            return`;

const NODE_SYNC = `import { server, allRecords } from './serenibase-server.js'

// Read a whole table
for await (const product of allRecords('Products')) {
  console.log(product.fields.Name)
}

// Add many records: at most 100 in one request, all or nothing
await server('/tables/Orders/records', {
  method: 'POST',
  headers: { 'Idempotency-Key': 'import-2026-11-04-part-1' }, // safe to send again
  body: { records: [{ fields: { Name: 'Ravi' } }, { fields: { Name: 'Meera' } }] },
})`;

const PYTHON_SYNC = `from serenibase_server import server, all_records

# Read a whole table
for product in all_records("Products"):
    print(product["fields"]["Name"])

# Add many records: at most 100 in one request, all or nothing
server(
    "POST",
    "/tables/Orders/records",
    headers={"Idempotency-Key": "import-2026-11-04-part-1"},  # safe to send again
    json={"records": [{"fields": {"Name": "Ravi"}}, {"fields": {"Name": "Meera"}}]},
)`;

const NODE_WHO = `import express from 'express'
import { server } from './serenibase-server.js'

const app = express()
app.use(express.json())

// Who is calling? Your app sends its user's access token along; SereniBase says whose it is
async function requireUser(req, res, next) {
  const authorization = req.get('Authorization')
  if (!authorization) return res.status(401).json({ message: 'Log in first.' })
  try {
    req.user = (await server('/auth/userinfo', { headers: { Authorization: authorization } })).data
  } catch (e) {
    return res.status(e.status === 401 ? 401 : 503).json({ message: e.message })
  }
  next()
}

app.post('/orders', requireUser, async (req, res, next) => {
  try {
    // The secret key skips Roles & rules, so your server decides what is allowed.
    // Never copy req.body as it is: set the price and the customer here
    const { data } = await server('/tables/Orders/records', {
      method: 'POST',
      body: { fields: { Name: req.user.email, Price: 499 } },
    })
    res.status(201).json({ id: data.id })
  } catch (e) {
    next(e)
  }
})

app.listen(3000)`;

export const GUIDE_CODE: Record<string, GuideCode[]> = {
  ...STEP_GUIDE_CODE,
  keys: [
    {
      title: 'Use a key',
      intro: 'Every request carries the key in the **X-Api-Key** header. A frontend uses the public key. A backend reads its secret key from its own settings, never from the code.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `const answer = await fetch('__BASE__/tables', {
  headers: { 'X-Api-Key': '__KEY__' },
})
const { data, error } = await answer.json()
console.log(error ? error.message : data)`,
        },
        {
          label: 'Backend (Node.js)',
          language: 'js',
          text: `// Start your server with SERENIBASE_SECRET_KEY=sk_live_… in its settings
const answer = await fetch('__BASE__/tables', {
  headers: { 'X-Api-Key': process.env.SERENIBASE_SECRET_KEY },
})
const { data, error } = await answer.json()
console.log(error ? error.message : data)`,
        },
        { label: 'cURL', language: 'bash', text: `curl "__BASE__/tables" -H "X-Api-Key: __KEY__"` },
      ],
    },
    {
      title: 'Change tables and fields from your server',
      intro: 'Needs **Base management API** on Overview, and a secret key with **Can change tables and fields**.',
      samples: [
        {
          label: 'cURL',
          language: 'bash',
          text: `# Add a text field "Status" to the table Orders
curl -X POST "__BASE__/tables/Orders/columns" \\
  -H "X-Api-Key: $SERENIBASE_SECRET_KEY" -H "Content-Type: application/json" \\
  -d '{"title": "Status", "uidt": "text", "meta": {"default": "draft"}}'`,
        },
      ],
    },
  ],
  login: [
    {
      title: 'Sign-up form',
      intro: 'Uses **serenibase.js** from Connect a frontend. Custom attributes are lists, also when there is one value.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api, login } from './serenibase.js'

// The fields to show, as set on User profile
const { data: profile } = await api('/auth/user-profile')
console.log(profile.fields, profile.attributes)

// The page the email's link opens. It must be a saved redirect address, letter for letter
const redirect_url = \`\${location.origin}/callback\`

export async function signUp({ email, password, firstName, company }) {
  const { data: user } = await api('/auth/signup', {
    method: 'POST',
    body: { email, password, first_name: firstName, attributes: { company: [company] }, redirect_url },
  })
  if (user.pending_activation) return 'Check your email to confirm your address.'
  await login(email, password)
  return 'Welcome!'
}`,
        },
      ],
    },
    {
      title: 'The page that links in emails open',
      intro: 'Put this page at a redirect address of the base. Links arrive with a **token** and a **type** in the address. A token works once. The whole flow is in **Email links**.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api } from './serenibase.js'

const params = new URLSearchParams(location.search)
const token = params.get('token')
const type = params.get('type')
history.replaceState(null, '', location.pathname) // keep the token out of the browser history

// Sign-up: confirm the address right away
if (type === 'verification') {
  await api('/auth/verify-email', { method: 'POST', body: { token } })
}

// Invite and password reset: show a password form, then call this
export async function choosePassword(newPassword) {
  if (type !== 'invite' && type !== 'password-reset') return
  await api('/auth/password', { method: 'POST', body: { token, new_password: newPassword } })
}

// "Forgot password?" and "Send the email again" links. The answer never tells whether the account exists.
// redirect_url must be a saved redirect address; without it the link opens the first one
const redirect_url = \`\${location.origin}/callback\`
export const forgotPassword = (email) => api('/auth/forgot-password', { method: 'POST', body: { email, redirect_url } })
export const sendAgain = (email) => api('/auth/resend-verification', { method: 'POST', body: { email, redirect_url } })`,
        },
      ],
    },
  ],
  rules: [
    {
      title: 'Hide what the user can’t do',
      intro: 'Ask once after login. This only makes your screens tidy: the server checks the rules on every request, whatever your app shows.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api } from './serenibase.js'

// Works for visitors too. read and write are 'all', 'own' or 'none'
const { data: me } = await api('/auth/permissions')

export const hasRole = (role) => me.roles.includes(role)
export const may = (action, table) => (me.tables.find((t) => t.name === table)?.[action] ?? 'none') !== 'none'

document.querySelector('#admin').hidden = !hasRole('manager')
document.querySelector('#new-order').hidden = !may('write', 'Orders')`,
        },
      ],
    },
    {
      title: 'Work with rules in your code',
      intro: 'You don’t send roles or rules. The server looks up the user of the access token and applies them to every request.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api, isLoggedIn } from './serenibase.js'

// With Read "Own" on Orders, the same request gives each user their own orders only
export async function myOrders() {
  try {
    return (await api('/tables/Orders/records')).data
  } catch (e) {
    if (e.code === 'app_access_required') throw new Error('Your account can’t use this app.')
    if (e.code === 'forbidden') throw new Error(isLoggedIn() ? 'You can’t see orders.' : 'Log in to see your orders.')
    throw e
  }
}`,
        },
        {
          label: 'Backend (Node.js)',
          language: 'js',
          text: `import { server } from './serenibase-server.js'

// Give your server's own users their rules: send the user's access token with a PUBLIC key.
// With a secret key the rules don't apply, whatever token you send
export const ordersOf = (accessToken) =>
  server('/tables/Orders/records', {
    headers: { 'X-Api-Key': '__KEY__', Authorization: \`Bearer \${accessToken}\` },
  })`,
        },
      ],
    },
  ],
  users: [
    {
      title: 'Manage users from your server',
      intro: 'Needs **User management API** on Overview, and a secret key with **Can manage app users**. Never call this from a frontend.',
      samples: [
        {
          label: 'Backend (Node.js)',
          language: 'js',
          text: `import { server } from './serenibase-server.js'

// Invite someone and give them a role. Send a password instead of invite to choose it for them
export async function addUser(email, role) {
  // Never pass on a role that the browser sends without checking it
  if (!['buyer', 'seller'].includes(role)) throw new Error('Unknown role')
  return (await server('/users', { method: 'POST', body: { email, invite: true, roles: [role] } })).data
}

// The full list of roles on this base. [] takes them all away
export const setRoles = (userId, roles) => server(\`/users/\${userId}/roles\`, { method: 'PUT', body: { roles } })

// Blocks the account on EVERY base of the workspace
export const block = (userId) => server(\`/users/\${userId}/block\`, { method: 'POST' })

// Every active user with a role on this base. A page can be short or empty: go on until there is no cursor
export async function activeUsers() {
  const users = []
  let cursor = null
  do {
    const query = new URLSearchParams({ status: 'active', limit: '100', ...(cursor && { cursor }) })
    const { data, meta } = await server(\`/users?\${query}\`)
    users.push(...data)
    cursor = meta.next_cursor
  } while (cursor)
  return users
}`,
        },
        {
          label: 'Backend (Python)',
          language: 'python',
          text: `from serenibase_server import server

# Invite someone and give them a role
user = server("POST", "/users", json={"email": "asha@example.com", "invite": True, "roles": ["buyer"]})["data"]

# The full list of roles on this base. [] takes them all away
server("PUT", f"/users/{user['id']}/roles", json={"roles": ["seller"]})`,
        },
      ],
    },
    {
      title: 'Let users change their own profile and password',
      intro: 'Uses **serenibase.js** from Connect a frontend. Users can’t change their email themselves yet: you do that on App users.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api, changePassword } from './serenibase.js'

// Only what you send changes. Attributes are lists
export const saveProfile = (first_name, company) =>
  api('/auth/profile', { method: 'PATCH', body: { first_name, attributes: { company: [company] } } })

export async function onChangePassword(current, next) {
  try {
    await changePassword(current, next)
    return 'Password changed. Other devices were logged out.'
  } catch (e) {
    if (e.code === 'invalid_credentials') return 'Your current password is wrong.'
    if (e.code === 'password_policy_violation') return e.message // names the rule, such as the minimum length
    throw e
  }
}`,
        },
      ],
    },
    {
      title: 'Show who is logged in',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api } from './serenibase.js'

const { data: me } = await api('/auth/userinfo')
console.log(me.sub, me.email, me.email_verified) // sub is the user's ID`,
        },
      ],
    },
  ],
  test: [
    {
      title: 'Test rules automatically',
      intro: 'The same check as a command, to run before each release. It asks for a private table the way a visitor would, and must be refused.',
      samples: [
        {
          label: 'cURL',
          language: 'bash',
          text: `status=$(curl -s -o /dev/null -w "%{http_code}" "__BASE__/tables/Orders/records?limit=1" \\
  -H "X-Api-Key: __KEY__")
if [ "$status" = "403" ]; then
  echo "Good: visitors can't read Orders"
else
  echo "Check the rules of Orders: got $status"
  exit 1
fi`,
        },
      ],
    },
  ],
  logs: [
    {
      title: 'Find a request from your code',
      intro: 'Every answer has a request ID. Save it with your own error reports, then search for it on Logs & usage.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api } from './serenibase.js'

try {
  await api('/tables/Orders/records', { method: 'POST', body: { fields: { Price: 'a lot' } } })
} catch (e) {
  console.error(e.status, e.code, e.message, e.requestId)
  e.details?.forEach((d) => console.error(d.field, d.issue)) // which field is wrong, and why
}`,
        },
        {
          label: 'Backend (Node.js)',
          language: 'js',
          text: `import { randomUUID } from 'node:crypto'
import { server } from './serenibase-server.js'

// Or choose the ID yourself, to follow one job through both systems. Letters, digits, - and _, up to 64
const id = \`import-\${randomUUID()}\`
await server('/tables/Products/records?limit=1', { headers: { 'X-Request-Id': id } })
console.log('Search for', id)`,
        },
      ],
    },
  ],
  storage: [
    {
      title: 'Upload, show and delete files',
      intro: 'Send the file itself as the body, not a form. The path after the folder is yours to choose, such as **2026/photo.png**.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api } from './serenibase.js'

const address = (folder, path) => \`/storage/\${folder}/\${path.split('/').map(encodeURIComponent).join('/')}\`

// file comes from <input type="file">. The same path again replaces the file
export const upload = (folder, path, file) => api(address(folder, path), { method: 'PUT', body: file })

// An <img> can't send the key, so ask for a link. It works for up to an hour: save the path, not the link.
// Files in a public folder always have a url, which doesn't expire
export async function showImage(img, folder, path) {
  const { data } = await api(\`\${address(folder, path)}?link=true\`)
  img.src = data.url
}

// Attach an uploaded file to a record. The list replaces the field, so send the files it has too.
// uploaded is the data that upload() answered with
export const attach = (table, id, field, files, uploaded) =>
  api(\`/tables/\${encodeURIComponent(table)}/records/\${id}\`, { method: 'PATCH', body: { fields: { [field]: [...files, uploaded] } } })

export const list = (folder, prefix = '') => api(\`/storage/\${folder}?\${new URLSearchParams({ prefix, limit: '50' })}\`)
export const remove = (folder, path) => api(address(folder, path), { method: 'DELETE' })`,
        },
        {
          label: 'Backend (Python)',
          language: 'python',
          text: `from serenibase_server import BASE_URL, http, server

# Upload
with open("invoice-1042.pdf", "rb") as f:
    server("PUT", "/storage/invoices/2026/invoice-1042.pdf", data=f)

# Download
res = http.get(f"{BASE_URL}/storage/invoices/2026/invoice-1042.pdf", timeout=60)
res.raise_for_status()
with open("copy.pdf", "wb") as f:
    f.write(res.content)`,
        },
        {
          label: 'cURL',
          language: 'bash',
          text: `curl -X PUT "__BASE__/storage/invoices/2026/invoice-1042.pdf" \\
  -H "X-Api-Key: $SERENIBASE_SECRET_KEY" --data-binary @invoice-1042.pdf

curl "__BASE__/storage/invoices?prefix=2026/" -H "X-Api-Key: $SERENIBASE_SECRET_KEY"`,
        },
      ],
    },
  ],
  frontend: [
    {
      title: '1. Add the helper file',
      intro: 'Save this as **serenibase.js**. It sends the key and the login with every request, renews the login in the background, waits when there are too many requests and turns refusals into errors. The other samples of this guide use it.',
      samples: [{ label: 'serenibase.js', language: 'js', text: FRONTEND_HELPER }],
    },
    {
      title: '2. Log in and out',
      intro: 'Skip this if your app has no login: its requests then count as Anonymous.',
      samples: [
        {
          label: 'JavaScript',
          language: 'js',
          text: `import { login, logout } from './serenibase.js'

document.querySelector('#login').addEventListener('submit', async (event) => {
  event.preventDefault()
  const form = new FormData(event.target)
  try {
    await login(form.get('email'), form.get('password'))
    location.href = '/orders'
  } catch (e) {
    document.querySelector('#message').textContent =
      e.code === 'invalid_credentials' ? 'Wrong email or password.' : e.message
  }
})

document.querySelector('#logout').addEventListener('click', logout)`,
        },
      ],
    },
    {
      title: '3. Read and save records',
      intro: 'Use the names of your own tables and fields: here the table is **Orders**.',
      samples: [
        { label: 'JavaScript', language: 'js', text: FRONTEND_RECORDS },
        { label: 'React', language: 'js', text: REACT_LIST },
      ],
    },
  ],
  backend: [
    {
      title: '1. Add the helper file',
      intro: 'It sends the secret key, waits when there are too many requests and reads long tables page by page. For any other language, send the same requests: they are plain HTTP and JSON.',
      samples: [
        { label: 'Node.js', language: 'js', text: NODE_HELPER },
        { label: 'Python', language: 'python', text: PYTHON_HELPER },
      ],
    },
    {
      title: '2. Read and write records',
      samples: [
        { label: 'Node.js', language: 'js', text: NODE_SYNC },
        { label: 'Python', language: 'python', text: PYTHON_SYNC },
      ],
    },
    {
      title: '3. Let your app call your own backend',
      intro: 'For work that must not happen in the browser, such as a payment. Your app sends its user’s access token to your backend, which asks SereniBase whose it is.',
      samples: [{ label: 'Node.js (Express)', language: 'js', text: NODE_WHO }],
    },
  ],
};
