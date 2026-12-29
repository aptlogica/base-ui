// Writes the in-app guide (Developer > Documentation > User guide) as a Markdown file, for people without access to
// the app. The in-app guide is the main copy: run this after changing it.
//
//   npm run export-guide                    writes ../sereni-base/docs/api-platform/GUIDE.md
//   npm run export-guide -- <file>          writes another file
//   npm run export-guide -- --check [file]  writes nothing, and fails when the file is out of date
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const file = resolve(args.find((a) => !a.startsWith('--')) ?? resolve(root, '../sereni-base/docs/api-platform/GUIDE.md'));

const vite = await createServer({ root, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { guideMarkdown } = await vite.ssrLoadModule('/src/pages/developer/guideMarkdown.ts');
  const text = guideMarkdown();
  if (check) {
    const saved = await readFile(file, 'utf8').catch(() => '');
    if (saved.replaceAll('\r\n', '\n') !== text) {
      console.error(`${file} is out of date: run "npm run export-guide"`);
      process.exitCode = 1;
    }
  } else {
    await writeFile(file, text);
    console.log(`Wrote ${file}`);
  }
} finally {
  await vite.close();
}
