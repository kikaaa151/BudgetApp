import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.APP_URL ?? 'http://localhost:5173/BudgetApp/'
const OUT = process.env.OUT ?? 'docs/screenshots/lang'
const languages = (process.argv[2] ?? 'en,de').split(',')
const routes = (process.argv[3] ?? 'dashboard,expenses,assistant,settings,settings/budget').split(',')
mkdirSync(OUT, { recursive: true })

const check = () => {
  const RAW_KEY = /^[a-z]+(\.[a-zA-Z_]+)+$/
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
  }
  const short = (s) => s.trim().replace(/\s+/g, ' ').slice(0, 60)
  const issues = []
  const vw = document.documentElement.clientWidth
  if (document.documentElement.scrollWidth > vw) issues.push(`horizontal overflow: page ${document.documentElement.scrollWidth}px > ${vw}px`)

  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || el.closest('[aria-hidden="true"]')) continue
    const ownText = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim()
    if (ownText && (RAW_KEY.test(ownText) || ownText.includes('{{'))) issues.push(`raw key/text: "${short(ownText)}"`)
    for (const attr of ['aria-label', 'placeholder', 'title']) {
      const v = el.getAttribute(attr)
      if (v && (RAW_KEY.test(v.trim()) || v.includes('{{'))) issues.push(`raw key in ${attr}: "${short(v)}"`)
    }
    if (!ownText) continue
    const r = el.getBoundingClientRect()
    if (r.right > vw + 1 || r.left < -1) issues.push(`outside viewport (${Math.round(r.left)}..${Math.round(r.right)}): "${short(ownText)}"`)
    const s = getComputedStyle(el)
    if (r.width <= 1 || r.height <= 1) continue // visually hidden (sr-only) text
    if (s.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) {
      if (s.textOverflow === 'ellipsis') issues.push(`warning: truncated with ellipsis (${el.scrollWidth}>${el.clientWidth}): "${short(ownText)}"`)
      else issues.push(`clipped text (${el.scrollWidth}>${el.clientWidth}): "${short(ownText)}"`)
    }
  }
  return [...new Set(issues)]
}

const browser = await chromium.launch()
let failures = 0
for (const lng of languages) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(`${BASE}#/start`)
  await page.evaluate((l) => localStorage.setItem('budgetapp.language', l), lng)
  await page.reload()
  await page.getByRole('button', { name: /ukážkovými|sample data|Beispieldaten/i }).click()
  await page.waitForURL(/#\/dashboard/)
  for (const route of routes) {
    await page.goto(`${BASE}#/${route}`)
    await page.waitForLoadState('networkidle')
    await page.locator('h1').first().waitFor({ timeout: 10_000 }).catch(() => {})
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(200)
    const lang = await page.evaluate(() => document.documentElement.lang)
    const name = `${lng}-${route.replaceAll('/', '-')}-375`
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
    const issues = await page.evaluate(check)
    if (lang !== lng) issues.unshift(`html lang is "${lang}", expected "${lng}"`)
    if (issues.some((i) => !i.startsWith('warning:'))) failures++
    console.log(name, issues.length ? issues : 'OK')
  }
  await context.close()
}
await browser.close()
process.exitCode = failures ? 1 : 0
