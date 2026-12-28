import { expect, test } from '@playwright/test'

test('onboarding → dashboard → add expense (local data)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const button = (name: string) => page.getByRole('button', { name, exact: true })

  await page.goto('#/start')
  await button('Začať').click()
  await expect(page.getByText('Krok 1 z 6')).toBeVisible()

  await button('Ďalej').click()
  await button('Pridať príjem').click()
  await expect(page.getByRole('alert').first()).toBeVisible()
  await page.getByLabel('Názov').fill('Mzda')
  await page.getByLabel('Suma mesačne').fill('2 000')
  await button('Pridať príjem').click()
  await expect(page.getByText('2 000,00 €').first()).toBeVisible()
  await button('Ďalej').click()

  await expect(page.getByText('Krok 2 z 6')).toBeVisible()
  await page.getByLabel('Názov').fill('Nájom')
  await page.getByLabel('Suma mesačne').fill('650')
  await button('Pridať fixný výdavok').click()
  await button('Ďalej').click()

  await expect(page.getByText('Krok 3 z 6')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Koľko máš teraz peňazí?' })).toBeVisible()
  await button('Preskočiť').click()

  await expect(page.getByText('Krok 4 z 6')).toBeVisible()
  await button('20 %').click()
  await button('Ďalej').click()

  await expect(page.getByText('Krok 5 z 6')).toBeVisible()
  await button('Preskočiť').click()

  await expect(page.getByText('Krok 6 z 6')).toBeVisible()
  await button('Dokončiť').click()

  await page.waitForURL(/#\/dashboard/)
  await expect(page.getByRole('heading', { name: 'Dnes môžeš minúť' })).toBeVisible()
  await expect(page.getByText('950,00 €').first()).toBeVisible()
  await page.getByText('Ako sa to počíta').click()
  await expect(page.getByText('−400,00 €')).toBeVisible()
  const before = await page.getByTestId('today-amount').innerText()

  await page.getByRole('button', { name: 'Pridať výdavok' }).filter({ visible: true }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Suma').fill('12,40')
  await dialog.getByLabel('Popis').fill('Lidl potraviny na víkend')
  await expect(dialog.getByRole('radio', { name: 'Jedlo a potraviny' })).toBeChecked()
  await dialog.getByRole('button', { name: 'Pridať výdavok' }).click()
  await expect(dialog).toBeHidden()

  await expect(page.getByText('Lidl potraviny na víkend')).toBeVisible()
  await expect(page.getByText('12,40 €').first()).toBeVisible()
  await expect(page.getByTestId('today-amount')).not.toHaveText(before)

  await page.reload()
  await expect(page.getByText('Lidl potraviny na víkend')).toBeVisible()
})
