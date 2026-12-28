import { expect, test } from '@playwright/test'

// Payday on the 1st makes the period the calendar month; rent due on the 31st (= last day of the month)
// therefore always falls between today and the next payday, whatever the date.
test('unpaid rent before payday limits what can be spent; ticking it paid subtracts it once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const button = (name: string) => page.getByRole('button', { name, exact: true })

  await page.goto('#/start')
  await button('Začať').click()
  await expect(page.getByText('Krok 1 z 6')).toBeVisible()
  await page.getByLabel('Názov').fill('Mzda')
  await page.getByLabel('Suma mesačne').fill('2 000')
  await button('Pridať príjem').click()
  await expect(page.getByText('2 000,00 €').first()).toBeVisible()
  await page.getByLabel('Deň výplaty').selectOption('1')
  await button('Ďalej').click()

  await expect(page.getByText('Krok 2 z 6')).toBeVisible()
  await page.getByLabel('Názov').fill('Nájom')
  await page.getByLabel('Suma mesačne').fill('650')
  await page.getByLabel('Deň splatnosti').selectOption('31')
  await button('Pridať fixný výdavok').click()
  await expect(page.getByText(/splatné 31\./)).toBeVisible()
  await button('Ďalej').click()

  await expect(page.getByText('Krok 3 z 6')).toBeVisible()
  const paidHeading = page.getByRole('heading', { name: 'Ktoré platby z tohto obdobia sú už zaplatené?' })
  await expect(paidHeading).toHaveCount(0)
  await page.getByLabel('Na bežnom účte').fill('100')
  await page.getByLabel('Na sporiacom účte').fill('5 000')
  await expect(paidHeading).toBeVisible()
  const rent = page.getByRole('checkbox', { name: /Nájom/ })
  await expect(rent).not.toBeChecked()
  await button('Ďalej').click()

  await expect(page.getByText('Krok 4 z 6')).toBeVisible()
  await button('Ďalej').click()
  await expect(page.getByText('Krok 5 z 6')).toBeVisible()
  await button('Nastaviť rezervu').click()
  await expect(page.getByLabel('Už nasporené')).toHaveValue(/^5\s?000(,00)?$/)
  await expect(page.getByText('Predvyplnené zo sporiaceho účtu.')).toBeVisible()
  await button('Preskočiť').click()
  await expect(page.getByText('Krok 6 z 6')).toBeVisible()
  await button('Dokončiť').click()
  await page.waitForURL(/#\/dashboard/)

  // The 5 000 € savings account is shown apart; it is not money to spend.
  await expect(page.locator('.chip', { hasText: 'Sporiaci' }).getByText(/^5\s000,00\s€$/)).toBeVisible()
  const big = page.getByTestId('today-amount')
  await expect(big).toHaveText('0,00 €')
  await expect(page.getByText('Na účte je 100,00 €, do výplaty treba zaplatiť ešte 650,00 €. Chýba 550,00 €.')).toBeVisible()
  await expect(page.getByText('Nezaplatené spolu')).toBeVisible()

  const paid = page.getByRole('checkbox', { name: 'Zaplatené: Nájom' })
  await paid.click()
  await expect(paid).toBeChecked()
  await expect(page.getByText('Nezaplatené spolu')).toHaveCount(0)
  await expect(page.getByText('Všetky platby do výplaty sú zaplatené.')).toBeVisible()
  await expect(page.getByText('Na účte je −550,00 €. Do výplaty chýba 550,00 €.')).toBeVisible()
  await expect(big).toHaveText('0,00 €')

  await paid.click()
  await expect(paid).not.toBeChecked()
  await expect(page.getByText('Nezaplatené spolu')).toBeVisible()
  await expect(page.getByText('Na účte je 100,00 €, do výplaty treba zaplatiť ešte 650,00 €. Chýba 550,00 €.')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Zaplatené: Nájom' })).not.toBeChecked()
  await expect(page.getByText('Chýba 550,00 €')).toBeVisible()

  await page.goto('#/settings')
  await expect(page.getByRole('link', { name: /Zostatok na účtoch/ })).toContainText(/100,00\s€\s*\+ sporiaci 5\s000,00\s€/)
})
