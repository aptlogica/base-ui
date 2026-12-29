// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { GuideCode } from './userGuideCode';

// The code of the step-by-step guides (stepGuides.ts), by topic key. Everything uses serenibase.js, the helper file
// of "Connect a frontend".

const FIRST_PAGE = `<!doctype html>
<html lang="en">
  <meta charset="utf-8" />
  <title>My first app</title>

  <form id="login">
    <input name="email" type="email" placeholder="Email" required />
    <input name="password" type="password" placeholder="Password" required />
    <button>Log in</button>
  </form>
  <p id="message" role="alert"></p>
  <button id="logout" hidden>Log out</button>
  <ul id="orders"></ul>

  <script type="module">
    import { api, login, logout, isLoggedIn } from './serenibase.js'
    const $ = (id) => document.getElementById(id)

    async function show() {
      $('login').hidden = isLoggedIn()
      $('logout').hidden = !isLoggedIn()
      $('message').textContent = ''
      $('orders').replaceChildren()
      if (!isLoggedIn()) return
      const { data } = await api('/tables/Orders/records?limit=20')
      for (const order of data) {
        const item = document.createElement('li')
        item.textContent = order.fields.Name // textContent, never innerHTML: users can type HTML
        $('orders').append(item)
      }
      if (data.length === 0) $('message').textContent = 'No orders yet.'
    }
    const attempt = (work) => work().then(show).catch((e) => { $('message').textContent = e.message })

    $('login').addEventListener('submit', (event) => {
      event.preventDefault()
      const form = new FormData(event.target)
      attempt(() => login(form.get('email'), form.get('password')))
    })
    $('logout').addEventListener('click', () => attempt(logout))
    attempt(async () => {})
  </script>
</html>`;

const CALLBACK_REACT = `import { useEffect, useRef, useState } from 'react'
import { api } from './serenibase.js'

const messages = {
  invalid_one_time_token: 'This link was used already or has expired. Ask for a new one.',
}
const textOf = (e) => messages[e.code] ?? e.message

// The page at your redirect address, for example /callback
export function Callback() {
  const [{ token, type }] = useState(() => Object.fromEntries(new URLSearchParams(location.search)))
  const [message, setMessage] = useState('')
  const [done, setDone] = useState(false)
  const asked = useRef(false)

  useEffect(() => {
    if (type !== 'verification' || asked.current) return
    asked.current = true // in development React runs this twice, and a token works once
    api('/auth/verify-email', { method: 'POST', body: { token } })
      .then(() => { setMessage('Email confirmed. You can log in now.'); setDone(true) })
      .catch((e) => setMessage(textOf(e)))
  }, [token, type])

  async function savePassword(event) {
    event.preventDefault()
    const new_password = new FormData(event.target).get('password')
    try {
      await api('/auth/password', { method: 'POST', body: { token, new_password } })
      setMessage('Password saved. You can log in now.')
      setDone(true)
    } catch (e) {
      setMessage(textOf(e))
    }
  }

  const choosesPassword = type === 'invite' || type === 'password-reset'
  return (
    <main>
      {choosesPassword && !done && (
        <form onSubmit={savePassword}>
          <h1>{type === 'invite' ? 'Welcome! Choose a password' : 'Choose a new password'}</h1>
          <input name="password" type="password" autoComplete="new-password" required />
          <button>Save</button>
        </form>
      )}
      <p role="status">{message}</p>
      {done && <a href="/login">Log in</a>}
    </main>
  )
}`;

const LOAD_MORE = `import { useEffect, useState } from 'react'
import { api } from './serenibase.js'

const pageOf = (cursor) => {
  const query = new URLSearchParams({ 'filter[Status]': 'Open', sort: '-created_at', limit: '20', ...(cursor && { cursor }) })
  return api(\`/tables/Orders/records?\${query}\`)
}

export function OpenOrders() {
  const [orders, setOrders] = useState([])
  const [cursor, setCursor] = useState(null) // of the next page; null when there is none
  const [busy, setBusy] = useState(true)

  const add = ({ data, meta }) => {
    setOrders((shown) => [...shown, ...data])
    setCursor(meta.has_more ? meta.next_cursor : null)
    setBusy(false)
  }
  useEffect(() => {
    let current = true
    pageOf().then((page) => current && add(page))
    return () => { current = false }
  }, [])

  return (
    <>
      <ul>{orders.map((order) => <li key={order.id}>{order.fields.Name}</li>)}</ul>
      {cursor && <button disabled={busy} onClick={() => { setBusy(true); pageOf(cursor).then(add) }}>Load more</button>}
    </>
  )
}`;

const NEXT_PREVIOUS = `import { api } from './serenibase.js'

// The cursor of each page seen so far. The first page has none
const cursors = [null]
let page = 0

export async function showPage(number) {
  const cursor = cursors[number]
  const query = new URLSearchParams({ sort: 'Name', limit: '20', ...(cursor && { cursor }) })
  const { data, meta } = await api(\`/tables/Customers/records?\${query}\`)
  page = number
  if (meta.has_more) cursors[page + 1] = meta.next_cursor
  return { records: data, hasPrevious: page > 0, hasNext: meta.has_more }
}

export const nextPage = () => showPage(page + 1)
export const previousPage = () => showPage(page - 1)`;

const WATCH = `import { api } from './serenibase.js'

// Calls onChange with the records that were added or changed. Returns a function that stops it
export function watch(table, onChange, seconds = 30) {
  let since = null // the newest updated_at seen, by the server's clock
  let last = new Set() // what was already seen with exactly this time
  let busy = false

  async function check() {
    if (busy || document.hidden) return
    busy = true
    try {
      if (since === null) {
        // The first time: only find out where to start
        const { data } = await api(\`/tables/\${encodeURIComponent(table)}/records?sort=-updated_at&limit=1\`)
        since = data[0]?.updated_at ?? '1970-01-01T00:00:00Z'
        last = new Set(data.map((r) => r.id + r.updated_at))
        return
      }
      let cursor = null
      do {
        const query = new URLSearchParams({ 'filter[updated_at][gte]': since, sort: 'updated_at', limit: '200', ...(cursor && { cursor }) })
        const { data, meta } = await api(\`/tables/\${encodeURIComponent(table)}/records?\${query}\`)
        const changed = data.filter((r) => !last.has(r.id + r.updated_at))
        if (changed.length > 0) onChange(changed)
        if (data.length > 0) {
          const newest = data.at(-1).updated_at
          last = new Set(data.filter((r) => r.updated_at === newest).map((r) => r.id + r.updated_at))
          if (!meta.has_more) since = newest
        }
        cursor = meta.has_more ? meta.next_cursor : null
      } while (cursor)
    } catch (e) {
      console.warn('Could not check for changes; trying again later.', e.message)
    } finally {
      busy = false
    }
  }

  check()
  const timer = setInterval(check, seconds * 1000)
  document.addEventListener('visibilitychange', check)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
  }
}`;

export const STEP_GUIDE_CODE: Record<string, GuideCode[]> = {
  'first-app': [
    {
      title: 'index.html',
      intro: 'Next to **serenibase.js**, whose code is in **Connect a frontend**. The table is called **Orders** and has a field **Name**: change both to yours.',
      samples: [{ label: 'index.html', language: 'html', text: FIRST_PAGE }],
    },
  ],
  'email-links': [
    {
      title: 'The callback page in React',
      intro: 'For plain JavaScript, see **The page that links in emails open** in Login settings, which also has the “Forgot password?” request.',
      samples: [{ label: 'React', language: 'js', text: CALLBACK_REACT }],
    },
  ],
  'need-backend': [
    {
      title: 'Save something for a user from your server',
      intro: 'Uses **serenibase-server.js** from Connect a backend.',
      samples: [
        {
          label: 'Backend (Node.js)',
          language: 'js',
          text: `import { server } from './serenibase-server.js'

// user is what /auth/userinfo answered for the access token your app sent along: see Connect a backend, step 3.
// The amount comes from your own payment provider, never from the browser
export const savePayment = (user, orderId, amount) =>
  server('/tables/Payments/records', {
    method: 'POST',
    headers: { 'Idempotency-Key': \`payment-\${orderId}\` }, // a second try doesn't save it twice
    body: { owner: user.sub, fields: { Order: [orderId], Amount: amount } },
  })`,
        },
      ],
    },
  ],
  'stay-signed-in': [
    {
      title: 'What the helper does for you',
      intro: 'With **serenibase.js** you only write this. The login, the renewal and the retry are in the helper.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api, login, logout, isLoggedIn } from './serenibase.js'

const messages = {
  invalid_credentials: 'Wrong email or password.',
  account_setup_incomplete: 'Confirm your email first. We can send the link again.',
  app_access_required: 'Your account can’t use this app yet.',
  user_disabled: 'Your account is blocked.',
}

export async function onLogin(email, password) {
  try {
    await login(email, password)
    return null
  } catch (e) {
    return messages[e.code] ?? e.message
  }
}

// On every page that needs a login. The login can end at any time, so look again after each error
export async function loadOrders() {
  try {
    return (await api('/tables/Orders/records')).data
  } catch (e) {
    if (!isLoggedIn()) location.href = '/login'
    throw e
  }
}

export const onLogout = () => logout().finally(() => { location.href = '/login' })`,
        },
      ],
    },
  ],
  lists: [
    {
      title: 'Load more, and Next and Previous',
      samples: [
        { label: 'Load more (React)', language: 'js', text: LOAD_MORE },
        { label: 'Next and Previous (JavaScript)', language: 'js', text: NEXT_PREVIOUS },
      ],
    },
    {
      title: 'Check for changes',
      samples: [{ label: 'Frontend (JavaScript)', language: 'js', text: WATCH }],
    },
    {
      title: 'Save without overwriting someone else',
      intro: 'When two people change the same field, the last one wins. These two ways prevent that.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api } from './serenibase.js'

// An edit form: save only if nobody changed the record since you read it.
// Send updated_at as the text you got. A JavaScript Date drops the last digits, and then it never matches
export async function save(order, fields) {
  try {
    return (await api(\`/tables/Orders/records/\${order.id}\`, { method: 'PATCH', body: { fields, if_updated_at: order.updated_at } })).data
  } catch (e) {
    if (e.code === 'record_changed') throw new Error('Someone else changed this order. Reload it and try again.')
    throw e
  }
}

// A number: say how much to add, not what it becomes
export const sellOne = (productId) =>
  api(\`/tables/Products/records/\${productId}\`, { method: 'PATCH', body: { fields: { Stock: { add: -1 } } } })`,
        },
      ],
    },
  ],
  files: [
    {
      title: 'Upload a photo and attach it to a record',
      intro: 'The table is **Products**, and **Photos** is an attachment field. More requests are in **Storage API**.',
      samples: [
        {
          label: 'Frontend (JavaScript)',
          language: 'js',
          text: `import { api } from './serenibase.js'

// file comes from <input type="file">
export async function addPhoto(product, file) {
  // A unique name, so nobody's file is replaced
  const path = \`photos/\${crypto.randomUUID()}-\${encodeURIComponent(file.name)}\`
  const { data: uploaded } = await api(\`/storage/\${path}\`, { method: 'PUT', body: file })

  // The field is the whole list: send the photos it has, and the new one
  const Photos = [...(product.fields.Photos ?? []), uploaded]
  const { data } = await api(\`/tables/Products/records/\${product.id}\`, { method: 'PATCH', body: { fields: { Photos } } })
  return data
}

// Each photo of a record has a url for an <img>. It works for 1 to 2 hours: read the record again for a new one
export function showPhotos(product, list) {
  list.replaceChildren(...(product.fields.Photos ?? []).map((photo) => {
    const img = document.createElement('img')
    img.src = photo.url
    img.alt = photo.title
    return img
  }))
}`,
        },
      ],
    },
  ],
};
