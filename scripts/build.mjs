import {fileURLToPath} from 'node:url'
import {mkdir, rm, copyFile, readFile} from 'node:fs/promises'
import {resolve, dirname} from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = resolve(root, 'dist')
// Explicit allowlist. Keep Go examples, tests, docs and local config out of the Worker.
const files = [
  'index.html', 'src/model.js', 'src/map.js', 'src/app.js', 'src/style.css',
  'assets/favicon.svg', 'assets/sans.woff2', 'assets/mono.woff', 'assets/bold.woff',
  'assets/sans-license.txt', 'assets/mono-license.txt', 'LICENSE',
  'hosting/preview.jpg', 'hosting/404.html', 'hosting/_headers', 'hosting/robots.txt'
]
// The edge serves by extension, so an HTML body can still return 200 text/css.
const css = await readFile(resolve(root, 'src/style.css'), 'utf8')
if (/<(?:!doctype\s+html|html\b|head\b|body\b|script\b)/i.test(css)
    || ![':root', '.workspace', '#graph', '#nodes'].every(selector => css.includes(selector))) {
  throw new Error('src/style.css is HTML or lacks required simulator styles. Deployment stopped.')
}
await rm(out, {recursive:true, force:true})
for (const file of files) {
  const dest = resolve(out, file.replace(/^hosting\//, ''))
  await mkdir(dirname(dest), {recursive:true})
  await copyFile(resolve(root, file), dest)
}
console.log('Built ' + files.length + ' site files in dist/')
