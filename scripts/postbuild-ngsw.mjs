import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// The WebLLM chunk is several MB: keep it out of the service worker's install-time prefetch.
const LIMIT = 1024 * 1024
const dist = resolve('dist/browser')
const file = resolve(dist, 'ngsw.json')
if (!existsSync(file)) process.exit(0)

const manifest = JSON.parse(readFileSync(file, 'utf8'))
const app = manifest.assetGroups.find((g) => g.name === 'app')
const lazy = manifest.assetGroups.find((g) => g.name === 'large-lazy')
const base = manifest.index.replace(/index\.html$/, '')
const large = app.urls.filter((url) => url.endsWith('.js') && statSync(resolve(dist, url.slice(base.length))).size > LIMIT)
app.urls = app.urls.filter((url) => !large.includes(url))
lazy.urls.push(...large)
writeFileSync(file, JSON.stringify(manifest, null, 2), 'utf8')
console.log(`ngsw: ${large.length} large chunk(s) cached lazily: ${large.join(', ') || '-'}`)
