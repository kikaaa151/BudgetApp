import { expect, test } from '@playwright/test'

test('settings overview shows current values and each row opens its own page', async ({ page }) => {
  await page.goto('#/start')
  await page.getByRole('button', { name: 'Vyskúšať s ukážkovými dátami' }).click()
  await page.waitForURL(/#\/dashboard/)

  await page.goto('#/settings/budget')
  await page.waitForURL(/#\/settings$/)
  const savingsRow = page.getByRole('link', { name: /^Sporenie/ })
  await expect(savingsRow).toContainText('20 %')

  await savingsRow.click()
  await page.waitForURL(/#\/settings\/savings/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sporenie' })).toBeVisible()
  await page.getByRole('button', { name: '30 %', exact: true }).click()
  await expect(page.getByLabel('Koľko z príjmu chceš sporiť')).toHaveValue('30')
  await page.getByRole('button', { name: 'Uložiť sporenie' }).click()
  await expect(page.getByText('Sporenie je uložené.')).toBeVisible()
  await expect(page.getByText(/^Odkladáš 30\s%\sz príjmu/)).toBeVisible()

  await page.getByRole('link', { name: 'Nastavenia', exact: true }).first().click()
  await expect(page.getByRole('link', { name: /^Sporenie/ })).toContainText('30 %')

  await page.getByRole('link', { name: /^Fixné výdavky/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixné výdavky' })).toBeVisible()
  await page.getByText('Ako to funguje').click()
  await expect(page.getByText(/Fixné výdavky sú platby/)).toBeVisible()
})
