import {fileURLToPath} from 'node:url'
import {mkdir, rm, copyFile} from 'node:fs/promises'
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
await rm(out, {recursive:true, force:true})
for (const file of files) {
  const dest = resolve(out, file.replace(/^hosting\//, ''))
  await mkdir(dirname(dest), {recursive:true})
  await copyFile(resolve(root, file), dest)
}
console.log('Built ' + files.length + ' site files in dist/')
