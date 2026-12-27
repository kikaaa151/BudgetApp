import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

const url = pathToFileURL('docs/design/v2/mockup.html').href
const auditSource = readFileSync('scripts/ui-audit.mjs', 'utf8').match(/export const audit = (\(\) => \{[\s\S]*?\n\})\n/)[1]
const audit = eval(auditSource)
const shots = [
  ['dash', 'dark', 'lime', 375], ['dash', 'light', 'lime', 375], ['dash', 'dark', 'lime', 1440], ['dash', 'light', 'lime', 1440],
  ['exp', 'dark', 'lime', 375], ['exp', 'light', 'sky', 1440], ['set', 'dark', 'coral', 375], ['set', 'light', 'mint', 1440],
  ['dash', 'dark', 'sky', 375, '&sheet=1'], ['dash', 'light', 'amber', 1440, '&sheet=1'],
]
const browser = await chromium.launch()
for (const [screen, theme, accent, w, extra = ''] of shots) {
  const page = await browser.newPage({ viewport: { width: w, height: w < 400 ? 812 : 1000 } })
  await page.goto(`${url}?screen=${screen}&theme=${theme}&accent=${accent}${extra}`)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(1200)
  const name = `${screen}${extra ? '-sheet' : ''}-${theme}-${accent}-${w}`
  await page.screenshot({ path: `docs/design/v2/${name}.png`, fullPage: !extra })
  const issues = await page.evaluate(audit)
  console.log(name, issues.length ? issues : 'OK')
  await page.close()
}
await browser.close()
