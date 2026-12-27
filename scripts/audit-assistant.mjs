import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.APP_URL ?? 'http://localhost:5173/BudgetApp/'
const OUT = process.env.OUT ?? 'docs/screenshots/agent-c'
const themes = (process.env.THEMES ?? 'light,dark').split(',')
const QUESTIONS = ['Môžem si kúpiť niečo za 60 €?', 'Koľko mi ostalo na jedlo?', 'Čo ak chcem šetriť 30 %?', 'Koľko môžem dnes minúť?']
mkdirSync(OUT, { recursive: true })

// Copied from scripts/ui-audit.mjs (runs inside the page).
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
    if (!text || !visible(el) || el.closest('[aria-hidden="true"]')) continue
    const s = getComputedStyle(el)
    const size = parseFloat(s.fontSize)
    if (size < 12) issues.push(`font ${size}px: ${el.textContent.trim().slice(0, 40)}`)
    if (parseFloat(s.opacity) < 1 || el.closest('[disabled]')) continue
    const [a, b] = [lum(parse(s.color)), lum(bgOf(el))].sort((x, y) => y - x)
    const ratio = (a + 0.05) / (b + 0.05)
    if (ratio < 4.5) issues.push(`contrast ${ratio.toFixed(2)}: ${el.textContent.trim().slice(0, 40)}`)
  }
  for (const el of document.querySelectorAll('button, a[href], input:not([type=radio]):not([type=checkbox]), select, [role=button]')) {
    if (!visible(el)) continue
    const r = el.getBoundingClientRect()
    if (r.height < 44 && r.width < 44) issues.push(`target ${Math.round(r.width)}x${Math.round(r.height)}: ${el.textContent.trim().slice(0, 30) || el.getAttribute('aria-label')}`)
    else if (r.height < 44) issues.push(`target h${Math.round(r.height)}: ${el.textContent.trim().slice(0, 30) || el.getAttribute('aria-label')}`)
  }
  for (const el of document.querySelectorAll('input, select, textarea')) {
    if (!visible(el) || el.type === 'hidden') continue
    const labelled = el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')
    if (!labelled) issues.push(`unlabelled ${el.tagName.toLowerCase()} ${el.name || el.type}`)
  }
  if (document.documentElement.scrollWidth > innerWidth) issues.push(`horizontal overflow ${document.documentElement.scrollWidth}px`)
  return [...new Set(issues)]
}

const browser = await chromium.launch()
let failures = 0
for (const theme of themes) {
  for (const [w, h] of [
    [375, 812],
    [1440, 1000],
  ]) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto(`${BASE}#/start`)
    await page.evaluate((th) => localStorage.setItem('budgetapp.theme', th), theme)
    await page.getByRole('button', { name: /ukážkovými|sample|Beispieldaten/i }).click()
    await page.waitForURL(/#\/dashboard/)
    await page.goto(`${BASE}#/assistant`)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)

    const input = page.getByLabel(/Otázka|Question|Frage/)
    for (const q of QUESTIONS) {
      await input.fill(q)
      await input.press('Enter')
    }
    const replies = await page.locator('[role=log] > div').allInnerTexts()
    if (replies.length !== QUESTIONS.length) {
      failures++
      console.log(`expected ${QUESTIONS.length} replies, got ${replies.length}`)
    }
    QUESTIONS.forEach((q, i) => console.log(`  Q: ${q}\n  A: ${(replies[i] ?? '').replace(/\s+/g, ' ').trim()}`))

    await page.waitForTimeout(150)
    const name = `assistant-chat-${theme}-${w}`
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: w > 400 })
    if (w < 400) await page.screenshot({ path: `${OUT}/${name}-full.png`, fullPage: true })
    const issues = await page.evaluate(audit)
    if (issues.length) failures++
    console.log(name, issues.length ? issues : 'OK')
    await context.close()
  }
}
await browser.close()
process.exitCode = failures ? 1 : 0
