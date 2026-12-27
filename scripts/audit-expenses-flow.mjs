// Flow audit for the expenses feature: add/edit/delete via the dialog and the CSV import wizard.
// Usage: OUT=docs/screenshots/agent-b node scripts/audit-expenses-flow.mjs
import { chromium, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.APP_URL ?? 'http://localhost:5173/BudgetApp/'
const OUT = process.env.OUT ?? 'docs/screenshots/agent-b'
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

// Minimal windows-1250 encoder so the import exercises the encoding fallback like a real Slovak bank export.
const CP1250 = { á: 0xe1, ä: 0xe4, č: 0xe8, ď: 0xef, é: 0xe9, í: 0xed, ľ: 0xbe, ĺ: 0xe5, ň: 0xf2, ó: 0xf3, ô: 0xf4, ŕ: 0xe0, š: 0x9a, ť: 0x9d, ú: 0xfa, ý: 0xfd, ž: 0x9e, Ž: 0x8e, Š: 0x8a, Č: 0xc8, Ľ: 0xbc }
const cp1250 = (text) => Buffer.from([...text].map((ch) => CP1250[ch] ?? (ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : 0x3f)))

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const sk = (isoDate) => isoDate.split('-').reverse().join('.')
const addDays = (isoDate, n) => {
  const d = new Date(`${isoDate}T12:00:00`)
  d.setDate(d.getDate() + n)
  return iso(d)
}
// Demo data uses payday 2; its first expense of the current period is Kaufland 64,12 € on the period start.
const today = iso(new Date())
const periodStart = (() => {
  const d = new Date(`${today}T12:00:00`)
  if (d.getDate() < 2) d.setMonth(d.getMonth() - 1)
  d.setDate(2)
  return iso(d)
})()
const csvText = [
  'Dátum zaúčtovania;Suma;Mena;Protistrana;Správa pre prijímateľa',
  `${sk(periodStart)};-64,12;EUR;Kaufland Slovenská republika;Platba kartou`,
  `${sk(addDays(today, -1))};-23,80;EUR;Lekáreň Dr.Max Aupark;Platba kartou`,
  `${sk(addDays(today, -1))};-4,50;EUR;Bolt Operations;Jazda`,
  `${sk(addDays(today, -2))};1 980,00;EUR;Datalan a.s.;Mzda`,
  `${sk(addDays(today, -2))};-12,99;EUR;Netflix.com;Predplatné`,
  `32.13.2026;-5,00;EUR;Chybný riadok;`,
  `${sk(addDays(today, -3))};-31,45;EUR;Tesco Extra Zlaté piesky;Nákup potravín`,
].join('\r\n')

const browser = await chromium.launch()
let failures = 0
const check = async (page, name, { full = false } = {}) => {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full })
  const issues = await page.evaluate(audit)
  if (issues.length) failures++
  console.log(name, issues.length ? issues : 'OK')
}

for (const theme of ['light', 'dark']) {
  for (const [w, h] of [
    [375, 812],
    [1440, 1000],
  ]) {
    const tag = `${theme}-${w}`
    const context = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: 'reduce', locale: 'sk-SK' })
    const page = await context.newPage()
    page.on('pageerror', (e) => {
      failures++
      console.log('pageerror', e.message)
    })
    await page.goto(`${BASE}#/start`)
    await page.evaluate((th) => localStorage.setItem('budgetapp.theme', th), theme)
    await page.getByRole('button', { name: /ukážkovými/i }).click()
    await page.waitForURL(/#\/dashboard/)

    // Add from the dashboard
    await page.getByRole('button', { name: 'Pridať výdavok' }).filter({ visible: true }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Suma')).toBeFocused()
    await dialog.getByRole('button', { name: 'Pridať výdavok' }).click()
    await expect(dialog.getByText('Zadaj sumu, napríklad 12,50.')).toBeVisible()
    await check(page, `flow-add-errors-${tag}`)
    await dialog.getByLabel('Suma').fill('12,40')
    await dialog.getByLabel('Popis').fill('Lidl nákup')
    await expect(dialog.getByTestId('category-suggestion')).toContainText('Navrhnutá kategória:')
    const suggested = (await dialog.getByTestId('category-suggestion').locator('span').first().innerText()).trim()
    await expect(dialog.getByRole('radio', { name: suggested })).toBeChecked()
    console.log(`  suggested: ${suggested}`)
    await check(page, `flow-add-${tag}`)
    await dialog.getByRole('button', { name: 'Pridať výdavok' }).click()
    await expect(dialog).toBeHidden()

    // Find it in /expenses, edit, delete
    await page.goto(`${BASE}#/expenses`)
    const row = page.getByRole('button', { name: /Lidl nákup/ })
    await expect(row).toContainText('12,40 €')
    await row.click()
    await expect(dialog.getByLabel('Suma')).toHaveValue('12,40')
    await dialog.getByLabel('Suma').fill('15')
    await dialog.getByRole('radio', { name: 'Zábava' }).check()
    await check(page, `flow-edit-${tag}`)
    await dialog.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(dialog).toBeHidden()
    await expect(row).toContainText('15,00 €')
    await expect(row).toContainText('Zábava')
    await row.click()
    await dialog.getByRole('button', { name: 'Zmazať výdavok' }).click()
    await expect(dialog.getByText('Naozaj zmazať tento výdavok?')).toBeVisible()
    await check(page, `flow-delete-confirm-${tag}`)
    await dialog.getByRole('button', { name: 'Áno, zmazať' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('button', { name: /Lidl nákup/ })).toHaveCount(0)

    // Filters: empty state
    await page.getByLabel('Hľadať v popise').fill('neexistuje')
    await expect(page.getByText('Filtru nezodpovedá žiadny výdavok.')).toBeVisible()
    await check(page, `flow-filtered-empty-${tag}`)

    // Recurring: add a rule
    await page.goto(`${BASE}#/expenses/recurring`)
    await page.getByRole('button', { name: 'Pridať opakovanú platbu' }).click()
    await dialog.getByRole('button', { name: 'Pridať platbu' }).click()
    await check(page, `flow-recurring-errors-${tag}`)
    await dialog.getByLabel('Suma').fill('12,99')
    await dialog.getByLabel('Popis').fill('Netflix')
    await dialog.getByLabel('Kategória').selectOption({ label: 'Zábava' })
    await dialog.getByLabel('Prvá platba').fill(addDays(today, 3))
    await dialog.getByRole('button', { name: 'Pridať platbu' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('button', { name: /Netflix/ })).toContainText('12,99 €')
    await check(page, `flow-recurring-list-${tag}`, { full: true })

    // Import wizard
    await page.goto(`${BASE}#/expenses/import`)
    await page.locator('#csv-file').setInputFiles({ name: 'vypis-tatrabanka.csv', mimeType: 'text/csv', buffer: cp1250(csvText) })
    await expect(page.getByText('vypis-tatrabanka.csv: 7 riadkov')).toBeVisible()
    await expect(page.getByText(/Windows-1250/)).toBeVisible()
    await check(page, `flow-import-1-${tag}`)
    await page.getByRole('button', { name: 'Ďalej' }).click()
    await expect(page.getByText('Krok 2 z 4')).toBeVisible()
    await expect(page.getByLabel('Formát dátumu')).toHaveValue('DD.MM.YYYY')
    await check(page, `flow-import-2-${tag}`, { full: true })
    await page.getByRole('button', { name: 'Ďalej' }).click()
    await expect(page.getByText('Krok 3 z 4')).toBeVisible()
    await expect(page.getByText(/Riadok 7:/)).toBeVisible()
    await expect(page.getByText(/Možná duplicita/)).toBeVisible()
    await check(page, `flow-import-3-${tag}`, { full: true })
    await page.getByRole('button', { name: 'Ďalej' }).click()
    await expect(page.getByText('Krok 4 z 4')).toBeVisible()
    await check(page, `flow-import-4-${tag}`)
    await page.getByRole('button', { name: /^Importovať 4 výdavky$/ }).click()
    await expect(page.getByText('Hotovo, pridal som 4 výdavky.')).toBeVisible()
    await check(page, `flow-import-done-${tag}`)
    await page.getByRole('link', { name: 'Zobraziť výdavky' }).click()
    await expect(page.getByRole('button', { name: /Netflix\.com/ }).first()).toContainText('import')

    // Re-import: everything is already imported
    await page.goto(`${BASE}#/expenses/import`)
    await page.locator('#csv-file').setInputFiles({ name: 'vypis-tatrabanka.csv', mimeType: 'text/csv', buffer: cp1250(csvText) })
    await page.getByRole('button', { name: 'Ďalej' }).click()
    await page.getByRole('button', { name: 'Ďalej' }).click()
    await expect(page.getByText('Už importované, preskočím.')).toHaveCount(4)
    await check(page, `flow-import-again-${tag}`)

    // Import errors (same-hash navigation would keep the wizard state, so go through the list)
    await page.goto(`${BASE}#/expenses`)
    await page.getByRole('link', { name: 'Import z CSV' }).click()
    await page.locator('#csv-file').setInputFiles({ name: 'prazdny.csv', mimeType: 'text/csv', buffer: Buffer.from('') })
    await expect(page.getByText('Súbor je prázdny.', { exact: false })).toBeVisible()
    await page.locator('#csv-file').setInputFiles({ name: 'hlavicka.csv', mimeType: 'text/csv', buffer: Buffer.from('Dátum;Suma;Popis\r\n') })
    await expect(page.getByText('V súbore je iba hlavička', { exact: false })).toBeVisible()
    await check(page, `flow-import-error-${tag}`)
    await context.close()
  }
}
await browser.close()
console.log(failures ? `FAILED: ${failures} screens with issues` : 'All flows OK')
process.exitCode = failures ? 1 : 0
