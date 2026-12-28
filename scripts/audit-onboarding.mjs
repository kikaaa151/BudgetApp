// Walks the 6 onboarding steps in a fresh local space, screenshots each step and runs the UI audit.
// Usage: node scripts/audit-onboarding.mjs   (env: APP_URL, OUT, THEMES)
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.APP_URL ?? 'http://localhost:5173/BudgetApp/'
const OUT = process.env.OUT ?? 'docs/screenshots'
const themes = (process.env.THEMES ?? 'light,dark').split(',')
mkdirSync(OUT, { recursive: true })

// Copy of the audit() in scripts/ui-audit.mjs (that file runs on import, so it can't be imported).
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
    const shot = async (label) => {
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(150)
      const name = `onboarding-${label}-${theme}-${w}`
      await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
      const issues = await page.evaluate(audit)
      if (issues.length) failures++
      console.log(name, issues.length ? issues : 'OK')
    }
    const button = (name) => page.getByRole('button', { name, exact: true })
    const next = () => button('Ďalej').click()

    await page.goto(`${BASE}#/start`)
    await page.evaluate((th) => localStorage.setItem('budgetapp.theme', th), theme)
    await page.reload()
    await button('Začať').click()
    await page.waitForURL(/#\/onboarding/)
    await page.getByText('Krok 1 z 6').waitFor()

    // 1 income: validation errors, then add an irregular + regular income
    await next()
    await button('Pridať príjem').click()
    await shot('1-errors')
    await page.getByLabel('Názov').fill('Mzda')
    await page.getByLabel('Suma mesačne').fill('1 650')
    await button('Pridať príjem').click()
    await button('Pridať príjem').click()
    await page.getByLabel('Názov').fill('Brigády')
    await page.getByLabel('Druh príjmu').selectOption('irregular')
    await page.getByLabel('Istá suma mesačne').fill('150')
    await shot('1-income')
    await button('Pridať príjem').last().click()
    await page.getByLabel('Deň výplaty').selectOption('30')
    await next()

    // 2 fixed
    await page.getByText('Krok 2 z 6').waitFor()
    await page.getByLabel('Názov').fill('Nájom')
    await page.getByLabel('Suma mesačne').fill('650')
    await page.getByLabel('Deň splatnosti').selectOption('5')
    await button('Pridať fixný výdavok').click()
    await button('Pridať fixný výdavok').click()
    await page.getByLabel('Názov').fill('Poistenie auta')
    await page.getByText('Ročne', { exact: true }).click()
    await page.getByLabel('Suma za rok').fill('312')
    await page.getByLabel('Deň splatnosti').selectOption('31')
    await page.getByLabel('Mesiac splatnosti').selectOption('3')
    await shot('2-fixed-yearly')
    await button('Pridať fixný výdavok').last().click()
    await shot('2-fixed')
    await next()

    // 3 balances: invalid amount at the field, then all three balances + the already-paid checklist
    await page.getByText('Krok 3 z 6').waitFor()
    await shot('3-balances')
    await page.getByLabel('V hotovosti').fill('-5')
    await next()
    await shot('3-balances-error')
    await page.getByLabel('Na bežnom účte').fill('1 240,50')
    await page.getByLabel('V hotovosti').fill('85')
    await page.getByLabel('Na sporiacom účte').fill('3 000')
    await page.getByRole('heading', { name: 'Ktoré platby z tohto obdobia sú už zaplatené?' }).waitFor()
    await shot('3-balances-filled')
    await next()

    // 4 savings: push to 80 % to show the warning, then apply the max
    await page.getByText('Krok 4 z 6').waitFor()
    await page.getByLabel('Koľko z príjmu chceš sporiť').focus()
    await page.keyboard.press('End')
    await shot('4-savings-warning')
    await button('20 %').click()
    await shot('4-savings')
    await next()

    // 5 goals: reserve preselects the recommended 6 months (irregular income); custom amount shows validation
    await page.getByText('Krok 5 z 6').waitFor()
    await button('Nastaviť rezervu').click()
    await page.getByRole('radio', { name: /^6 mesiacov · odporúčané/ }).waitFor()
    if (!(await page.getByRole('radio', { name: /^6 mesiacov · odporúčané/ }).isChecked())) throw new Error('recommended reserve not preselected')
    await shot('5-reserve')
    await page.getByRole('radio', { name: 'Vlastná suma' }).click()
    await page.getByLabel('Cieľová suma rezervy').fill('5000')
    await page.getByLabel('Už nasporené').fill('6000')
    await button('Nastaviť rezervu').last().click()
    await shot('5-goals-error')
    await page.getByRole('radio', { name: /^6 mesiacov/ }).click()
    await page.getByLabel('Už nasporené').fill('500')
    await button('Nastaviť rezervu').last().click()
    await page.getByText(/6 mesiacov nevyhnutných výdavkov/).waitFor()
    await button('Pridať cieľ').click()
    await page.getByLabel('Názov cieľa').fill('Dovolenka')
    await page.getByLabel('Cieľová suma', { exact: true }).fill('1200')
    await page.getByLabel('Termín').fill('2027-07-01')
    await button('Pridať cieľ').last().click()
    await shot('5-goals')
    await next()

    // 6 categories
    await page.getByText('Krok 6 z 6').waitFor()
    await shot('6-categories')
    await page.getByRole('button', { name: /^Jedlo a potraviny/ }).click()
    await page.getByLabel('Minimum mesačne').fill('300')
    await shot('6-category-edit')
    await button('Uložiť').click()
    await button('Pridať kategóriu').click()
    await page.getByLabel('Názov kategórie').fill('Domáce zvieratá')
    await button('Pridať kategóriu').last().click()
    await button('Dokončiť').click()
    await page.waitForURL(/#\/dashboard/)
    console.log(`onboarding-${theme}-${w} finished -> dashboard`)
    await context.close()
  }
}
await browser.close()
process.exitCode = failures ? 1 : 0
