# Files

An owner turns on the **Storage API** and makes folders in **Developer > Storage API**. **Roles & rules** decide who may read and write each folder.

```ts
const photos = sb.storage.from('photos')

await photos.upload('2026/cat.png', file)
const { url } = await photos.getUrl('2026/cat.png') // for <img src>
```

The path after the folder is yours to choose, and slashes make subfolders.

## Upload

`file` is a `Blob` or `File`, an `ArrayBuffer`, a `Uint8Array` or a text.

> **An existing file at the same path is replaced.** Put something unique in the path to keep both, such as the user's ID and the time.

```ts
await photos.upload(`${userId}/${Date.now()}-${file.name}`, file, {
  onProgress: ({ loaded, total }) => { bar.value = loaded / total },
  timeoutMs: 120_000, // large files need more than the default 30 seconds
})
```

- `onProgress` reports steps in browsers. In Node.js, and with a `fetch` of your own, it is called once at the end.
- The largest size is set for each base, up to 32 MB. A larger file is refused with `payload_too_large`.
- Every file is checked for viruses before it is stored.

From a form in a browser:

```ts
const input = document.querySelector<HTMLInputElement>('#file')!
input.addEventListener('change', async () => {
  const chosen = input.files?.[0]
  if (chosen) await photos.upload(chosen.name, chosen)
})
```

From a file on your server:

```ts
import { readFile } from 'node:fs/promises'

await photos.upload('reports/november.pdf', await readFile('november.pdf'))
```

## Show a file

An `<img>` tag can't send your key, so give it the `url` of the file.

```ts
const { url, url_expires_at } = await photos.getUrl('2026/cat.png')
image.src = url
```

| Folder | Who can open the `url` | How long |
|---|---|---|
| Private (the default) | Anyone who has it | Up to 1 hour, until `url_expires_at` |
| Public | Anyone who has or guesses it | As long as the folder is public |

Don't save a `url` that expires. Save the folder and path, and ask for a new `url` when you show the page.

## Download

```ts
const blob = await photos.download('2026/cat.png')
const bytes = new Uint8Array(await blob.arrayBuffer())
```

## List and delete

```ts
const page = await photos.list({ prefix: '2026/', limit: 50, link: true }) // link adds a url to each file
for await (const stored of photos.iterate({ prefix: '2026/' })) console.log(stored.path, stored.size)
await photos.delete('2026/cat.png')
```

`list` returns a page like records do, with `data`, `hasMore` and `next()`.

## Attach files to a record

Upload first, then add the file to an attachment field. `appendFiles` keeps the files the field already has:

```ts
const stored = await photos.upload('2026/cat.png', file)
await sb.table('Products').appendFiles(productId, 'Photos', stored)
```

`update` replaces the whole list instead. Use it to remove files:

```ts
const product = await sb.table('Products').get(productId)
const keep = product.fields.Photos.slice(1) // without the first one
await sb.table('Products').update(productId, { Photos: keep })
```

- The record gets its own copy, so you can delete the uploaded file afterwards.
- Everyone who can read the record can open its files. The `url` in a record works for 1 to 2 hours; read the record again for a new one.
- One field holds up to 50 files, and one call can add up to 20.
