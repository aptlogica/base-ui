// Copies the documentation of the SDKs into the app (Developer > Documentation > SDK, and the public page /guide/sdk).
// The main copy is docs/ of the serenibase-app-sdk repository: change the pages there, then run this.
//
//   npm run sync-sdk-docs                      copies from ../serenibase-app-sdk
//   npm run sync-sdk-docs -- <folder>          copies from another clone
//   npm run sync-sdk-docs -- --check [folder]  writes nothing, and fails when the copy is out of date
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const source = resolve(args.find((a) => !a.startsWith('--')) ?? resolve(root, '../serenibase-app-sdk'), 'docs');
const target = resolve(root, 'src/pages/developer/sdkDocs/content');
const read = async (file) => (await readFile(file, 'utf8')).replaceAll('\r\n', '\n');

const files = new Map([['docs.json', await read(resolve(source, 'docs.json'))]]);
for (const { id, groups } of JSON.parse(files.get('docs.json')).languages) {
  for (const page of groups.flatMap((g) => g.pages)) files.set(`${id}/${page}.md`, await read(resolve(source, id, `${page}.md`)));
}

if (args.includes('--check')) {
  for (const [name, text] of files) {
    if ((await read(resolve(target, name)).catch(() => '')) === text) continue;
    console.error(`${name} is out of date: run "npm run sync-sdk-docs"`);
    process.exitCode = 1;
  }
} else {
  await rm(target, { recursive: true, force: true });
  for (const [name, text] of files) {
    await mkdir(dirname(resolve(target, name)), { recursive: true });
    await writeFile(resolve(target, name), text);
  }
  console.log(`Copied ${files.size} files from ${source}`);
}
