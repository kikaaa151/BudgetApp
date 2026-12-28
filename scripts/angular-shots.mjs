import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

// Screenshots of the foundation screens: node scripts/angular-shots.mjs (expects the build served, see serve-dist.mjs).
const BASE = process.env.APP_URL ?? 'http://localhost:4173/BudgetApp/'
const OUT = process.env.OUT ?? 'docs/design/v2/angular'
const accent = process.env.ACCENT ?? 'lime'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
for (const theme of ['dark', 'light']) {
  for (const [w, h] of [
    [375, 812],
    [1440, 1000],
  ]) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: 'reduce', locale: 'sk-SK' })
    const page = await context.newPage()
    page.on('pageerror', (e) => console.log('pageerror', e.message))
    await page.goto(`${BASE}#/start`)
    await page.evaluate(([th, ac]) => {
      localStorage.setItem('budgetapp.theme', th)
      localStorage.setItem('budgetapp.accent', ac)
    }, [theme, accent])
    await page.reload()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `${OUT}/start-${theme}-${w}.png`, fullPage: true })
    await page.goto(`${BASE}#/privacy`)
    await page.locator('.prose').waitFor()
    await page.screenshot({ path: `${OUT}/privacy-${theme}-${w}.png`, fullPage: true })
    await page.goto(`${BASE}#/start`)
    await page.getByRole('button', { name: /ukážkovými/i }).click()
    await page.waitForURL(/#\/dashboard/)
    await page.locator('.hero').waitFor()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${OUT}/dashboard-${theme}-${w}.png`, fullPage: true })
    console.log('done', theme, w)
    await context.close()
  }
}
await browser.close()
