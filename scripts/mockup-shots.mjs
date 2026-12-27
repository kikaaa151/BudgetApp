import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'

const url = pathToFileURL('docs/design/mockup.html').href
const shots = [
  ['dash', 'light', 375, 812, false, ''],
  ['dash', 'light', 375, 812, true, ''],
  ['dash', 'dark', 375, 812, true, ''],
  ['dash', 'light', 375, 812, true, '&open=1'],
  ['dash', 'light', 1440, 1000, true, ''],
  ['dash', 'dark', 1440, 1000, true, ''],
  ['add', 'light', 375, 812, false, ''],
  ['add', 'dark', 1440, 900, false, ''],
]

const audit = () => {
  const parse = (c) => (c.match(/[\d.]+/g) ?? []).map(Number)
  const lum = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const bgOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor)
      if (c.length === 3 || (c.length === 4 && c[3] > 0.9)) return c.slice(0, 3)
    }
    return parse(getComputedStyle(document.body).backgroundColor).slice(0, 3)
  }
  const issues = []
  for (const el of document.querySelectorAll('body *')) {
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    const r = el.getBoundingClientRect()
    if (!text || r.width === 0 || getComputedStyle(el).visibility === 'hidden') continue
    const s = getComputedStyle(el)
    const size = parseFloat(s.fontSize)
    if (size < 12) issues.push(`font ${size}px: ${el.textContent.trim().slice(0, 30)}`)
    const [a, b] = [lum(parse(s.color)), lum(bgOf(el))].sort((x, y) => y - x)
    const ratio = (a + 0.05) / (b + 0.05)
    if (ratio < 4.5) issues.push(`contrast ${ratio.toFixed(2)}: ${el.textContent.trim().slice(0, 30)}`)
  }
  for (const el of document.querySelectorAll('button, a, input, label.opt')) {
    const r = el.getBoundingClientRect()
    if (r.width && r.height < 44 && !el.closest('.side') && !(el.type === 'radio' && el.closest('label')?.getBoundingClientRect().height >= 44)) issues.push(`target ${Math.round(r.height)}px: ${el.textContent.trim().slice(0, 30)}`)
  }
  if (document.documentElement.scrollWidth > innerWidth) issues.push(`horizontal overflow ${document.documentElement.scrollWidth}px`)
  return issues
}

const browser = await chromium.launch()
for (const [screen, theme, w, h, full, extra] of shots) {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  await page.goto(`${url}?screen=${screen}&theme=${theme}${extra}`)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  const name = `${screen}-${theme}-${w}${full ? '-full' : ''}${extra ? '-open' : ''}`
  await page.screenshot({ path: `docs/design/${name}.png`, fullPage: full })
  const issues = await page.evaluate(audit)
  console.log(name, issues.length ? issues : 'OK')
  await page.close()
}
await browser.close()
