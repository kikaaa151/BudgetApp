import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'

// Serves dist/browser under /BudgetApp/ (like GitHub Pages) for e2e tests and local previews.
const root = resolve('dist/browser')
const base = '/BudgetApp/'
const port = Number(process.env.PORT ?? process.argv[2] ?? 4173)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (url.pathname === '/' || url.pathname === base.slice(0, -1)) {
    res.writeHead(302, { location: base })
    return res.end()
  }
  if (!url.pathname.startsWith(base)) {
    res.writeHead(404)
    return res.end('Not found')
  }
  const relative = normalize(decodeURIComponent(url.pathname.slice(base.length))).replace(/^([/\\])+/, '')
  let file = join(root, relative)
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html')
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
  createReadStream(file)
    .on('error', () => res.end())
    .pipe(res)
}).listen(port, () => console.log(`Serving ${root} at http://localhost:${port}${base}`))
