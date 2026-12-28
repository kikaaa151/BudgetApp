import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

// Audits the signed-out auth screens (needs `npx vite --port 5173` with VITE_SUPABASE_* set).
const BASE = process.env.APP_URL ?? 'http://localhost:5173/BudgetApp/'
const OUT = process.env.OUT ?? 'docs/screenshots'
const themes = (process.env.THEMES ?? 'light,dark').split(',')
mkdirSync(OUT, { recursive: true })

export const audit = () => {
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
    if (el.closest('label') && el.closest('label').getBoundingClientRect().height >= 44) continue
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

/** Fakes one Supabase auth endpoint so the "e-mail sent" states can be audited without sending anything. */
const fakeAuth = (page, path, status, body) =>
  page.route(`**/auth/v1/${path}`, (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } })
      : route.fulfill({
          status,
          headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': '*', 'Content-Type': 'application/json', 'X-Supabase-Api-Version': '2024-01-01' },
          body: JSON.stringify(body),
        }),
  )
const fillRegister = async (page) => {
  await page.getByLabel('E-mail').fill('jana.novakova@example.com')
  await page.getByLabel('Nové heslo').fill('dlhe-heslo-123')
  await page.getByLabel('Heslo znova').fill('dlhe-heslo-123')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Vytvoriť účet', exact: true }).click()
}

/** Screens to check; `prepare` brings the page into a state worth auditing (e.g. visible field errors). */
const SCREENS = [
  { name: 'login', route: 'login' },
  {
    name: 'login-unconfirmed',
    route: 'login',
    prepare: async (page) => {
      await fakeAuth(page, 'token*', 400, { code: 'email_not_confirmed', error_code: 'email_not_confirmed', msg: 'Email not confirmed' })
      await page.getByLabel('E-mail').fill('jana.novakova@example.com')
      await page.getByLabel('Heslo', { exact: true }).fill('heslo-123')
      await page.getByRole('button', { name: 'Prihlásiť sa', exact: true }).click()
      await page.getByRole('button', { name: 'Poslať potvrdzovací e-mail znova' }).waitFor()
    },
  },
  { name: 'register', route: 'register' },
  {
    name: 'register-errors',
    route: 'register',
    prepare: (page) => page.getByRole('button', { name: /Vytvoriť účet|Create account|Konto erstellen/ }).last().click(),
  },
  {
    name: 'register-sent',
    route: 'register',
    prepare: async (page) => {
      const now = new Date().toISOString()
      await fakeAuth(page, 'signup*', 200, { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'jana.novakova@example.com', app_metadata: {}, user_metadata: {}, identities: [{ id: '1' }], created_at: now, updated_at: now })
      await fakeAuth(page, 'resend*', 429, { code: 'over_email_send_rate_limit', error_code: 'over_email_send_rate_limit', msg: 'rate limit' })
      await fillRegister(page)
      await page.getByText(/Poslali sme e-mail/).waitFor()
    },
  },
  { name: 'forgot', route: 'forgot' },
  {
    name: 'forgot-sent',
    route: 'forgot',
    prepare: async (page) => {
      await fakeAuth(page, 'recover*', 200, {})
      await page.getByLabel('E-mail').fill('jana.novakova@example.com')
      await page.getByRole('button', { name: 'Poslať odkaz' }).click()
      await page.getByText(/Poslali sme e-mail/).waitFor()
    },
  },
  { name: 'reset-password', route: 'reset-password' },
]

const browser = await chromium.launch()
let failures = 0
for (const theme of themes) {
  for (const [w, h] of [
    [375, 812],
    [1440, 1000],
  ]) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' })
    const page = await context.newPage()
    await page.goto(`${BASE}#/start`)
    await page.evaluate((th) => localStorage.setItem('budgetapp.theme', th), theme)
    for (const screen of SCREENS) {
      await page.goto('about:blank')
      await page.goto(`${BASE}#/${screen.route}`)
      await page.locator('h1').first().waitFor({ timeout: 10_000 })
      if (screen.prepare) await screen.prepare(page)
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(150)
      const name = `auth-${screen.name}-${theme}-${w}`
      await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
      const issues = await page.evaluate(audit)
      if (issues.length) failures++
      console.log(name, issues.length ? issues : 'OK')
    }
    await context.close()
  }
}
await browser.close()
process.exitCode = failures ? 1 : 0
