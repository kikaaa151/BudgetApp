import { expect, test } from '@playwright/test'

test('recording irregular income above the sure amount adds the extra on the dashboard', async ({ page }) => {
  await page.goto('#/start')
  await page.getByRole('button', { name: /ukážkovými/ }).click()
  await page.waitForURL(/#\/dashboard/)

  await page.goto('#/settings/income')
  await page.getByRole('button', { name: 'Zapísať prijatú sumu: Doučovanie matematiky' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Prijatá suma').fill('300')
  await dialog.getByLabel('Poznámka').fill('Letný kurz')
  await dialog.getByRole('button', { name: 'Zapísať', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: /Letný kurz/ })).toBeVisible()

  await page.goto('#/dashboard')
  await expect(page.getByText('Navyše z nepravidelného príjmu').first()).toBeVisible()
  await page.getByText('Ako sa to počíta').click()
  await expect(page.getByText('z toho do sporenia')).toBeVisible()

  await page.goto('#/settings/income')
  await page.getByRole('button', { name: /Letný kurz/ }).click()
  await dialog.getByRole('button', { name: 'Zmazať záznam' }).click()
  await dialog.getByRole('button', { name: 'Áno, zmazať' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: /Letný kurz/ })).toHaveCount(0)
})
