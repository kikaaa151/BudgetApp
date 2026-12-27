import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'

const svg = readFileSync('public/favicon.svg', 'utf8')
const icons = [
  ['public/pwa-192x192.png', 192, 0],
  ['public/pwa-512x512.png', 512, 0],
  ['public/maskable-512x512.png', 512, 0.12],
  ['public/apple-touch-icon.png', 180, 0.08],
]

const browser = await chromium.launch()
for (const [path, size, pad] of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  const inner = Math.round(size * (1 - pad * 2))
  await page.setContent(
    `<body style="margin:0;background:#1e5a96;display:grid;place-items:center;width:${size}px;height:${size}px">
      <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg', `<svg width="${inner}" height="${inner}"`)}</div></body>`,
  )
  await page.screenshot({ path, omitBackground: false })
  await page.close()
}
await browser.close()
console.log('icons written')
