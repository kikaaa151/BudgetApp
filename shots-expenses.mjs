// Temporary: screenshots + quick a11y audit of the expenses screens. Run: node shots-expenses.mjs
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const PORT = 4391
const BASE = `http://localhost:${PORT}/BudgetApp/`
const OUT = 'docs/design/v2/angular'
mkdirSync(OUT, { recursive: true })
const server = spawn(process.execPath, ['scripts/serve-dist.mjs', String(PORT)], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 800))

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
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
  }
  const issues = []
  for (const el of document.querySelectorAll('body *')) {
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!text || !visible(el) || el.closest('[aria-hidden="true"]') || el.closest('.sr-only')) continue
    const s = getComputedStyle(el)
    if (parseFloat(s.opacity) < 1 || el.closest('[disabled]')) continue
    const [a, b] = [lum(parse(s.color)), lum(bgOf(el))].sort((x, y) => y - x)
    const ratio = (a + 0.05) / (b + 0.05)
    if (ratio < 4.5) issues.push(`contrast ${ratio.toFixed(2)}: ${el.textContent.trim().slice(0, 40)}`)
  }
  for (const el of document.querySelectorAll('button, a[href], input, select, [role=radio]')) {
    if (!visible(el) || el.type === 'file') continue
    const r = el.getBoundingClientRect()
    if (r.height < 44) issues.push(`target ${Math.round(r.width)}x${Math.round(r.height)}: ${el.textContent.trim().slice(0, 30) || el.getAttribute('aria-label')}`)
  }
  if (document.documentElement.scrollWidth > innerWidth) issues.push(`horizontal overflow ${document.documentElement.scrollWidth}px`)
  return [...new Set(issues)]
}

const browser = await chromium.launch()
const report = []
const only = process.argv[2]
try {
  for (const [scheme, accent] of [['dark', 'lime'], ['light', 'sky']]) {
    for (const [w, h] of [[375, 812], [1440, 1000]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, locale: 'sk-SK', reducedMotion: 'reduce' })
      await ctx.addInitScript((a) => localStorage.setItem('budgetapp.accent', a), accent)
      const page = await ctx.newPage()
      page.on('pageerror', (e) => report.push(`pageerror ${e.message}`))
      await page.goto(BASE + '#/start')
      await page.getByRole('button', { name: 'Vyskúšať s ukážkovými dátami' }).click()
      await page.waitForURL(/dashboard/)
      const tag = `${scheme}-${accent}-${w}`
      const shot = async (name, fn) => {
        if (only && !name.startsWith(only)) return
        await fn()
        await page.waitForTimeout(500)
        await page.screenshot({ path: `${OUT}/${name}-${tag}.png`, fullPage: name !== 'sheet' && name !== 'edit' })
        report.push(`${name}-${tag}: ${JSON.stringify(await page.evaluate(audit))}`)
      }
      await shot('expenses', () => page.goto(BASE + '#/expenses'))
      await shot('sheet', async () => {
        await page.goto(BASE + '#/expenses')
        await page.getByRole('button', { name: /Pridať/ }).filter({ visible: true }).first().click()
        await page.getByRole('dialog').getByLabel('Suma').fill('12,40')
        await page.getByRole('dialog').getByLabel('Popis').fill('kaviaren foxford')
      })
      await shot('edit', async () => {
        await page.keyboard.press('Escape')
        await page.waitForTimeout(500)
        await page.locator('ul.groups button.li').first().click()
      })
      await shot('recurring', async () => {
        await page.keyboard.press('Escape')
        await page.goto(BASE + '#/expenses/recurring')
      })
      await shot('import', () => page.goto(BASE + '#/expenses/import'))
      await shot('importpreview', async () => {
        await page.goto(BASE + '#/expenses/import')
        const csv = 'Dátum;Suma;Popis;Poznámka\n' + Array.from({ length: 8 }, (_, i) => `${20 + i}.12.2026;-${(i + 1) * 3},40;${['LIDL SK', 'BOLT', 'DR MAX', 'NETFLIX', 'TESCO', 'SHELL', 'IKEA', 'Neznamy obchod'][i]};x`).join('\n')
        await page.getByLabel('Vybrať CSV súbor').setInputFiles({ name: 'vypis.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
        await page.getByRole('button', { name: 'Ďalej', exact: true }).click()
        await page.getByRole('button', { name: 'Ďalej', exact: true }).click()
      })
      await ctx.close()
    }
  }
} finally {
  await browser.close()
  server.kill()
}
writeFileSync(`${OUT}/audit.txt`, report.join('\n'))
console.log(report.join('\n'))
