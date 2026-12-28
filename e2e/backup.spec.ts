import { expect, test } from '@playwright/test'

test('backup: export JSON, change data, restore the backup', async ({ page }) => {
  await page.goto('#/start')
  await page.getByRole('button', { name: 'Vyskúšať s ukážkovými dátami' }).click()
  await page.waitForURL(/#\/dashboard/)

  await page.goto('#/settings/data')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportovať zálohu (JSON)' }).click()
  const backupPath = await (await downloadPromise).path()

  await page.goto('#/dashboard')
  await page.getByRole('button', { name: 'Pridať výdavok' }).filter({ visible: true }).first().click()
  const add = page.getByRole('dialog')
  await add.getByLabel('Suma').fill('99,99')
  await add.getByLabel('Popis').fill('Výdavok, ktorý obnova zmaže')
  const other = add.getByRole('radio', { name: 'Iné' })
  await other.click()
  await expect(other).toBeChecked()
  await add.getByRole('button', { name: 'Pridať výdavok' }).click()
  await expect(page.getByText('Výdavok, ktorý obnova zmaže')).toBeVisible()

  await page.goto('#/settings/data')
  await page.getByLabel('Vybrať súbor zálohy').setInputFiles(backupPath)
  const confirm = page.getByRole('dialog', { name: 'Nahradiť dáta zálohou?' })
  await expect(confirm).toBeVisible()
  await expect(confirm.getByText('Výdavky', { exact: true })).toBeVisible()
  await confirm.getByRole('button', { name: 'Nahradiť dáta' }).click()
  await expect(page.getByText(/Záloha je obnovená/)).toBeVisible()

  await page.goto('#/expenses')
  await expect(page.getByText('Výdavok, ktorý obnova zmaže')).toHaveCount(0)
})

test('backup: invalid file is rejected without changes', async ({ page }) => {
  await page.goto('#/start')
  await page.getByRole('button', { name: 'Vyskúšať s ukážkovými dátami' }).click()
  await page.waitForURL(/#\/dashboard/)
  await page.goto('#/settings/data')
  await page.getByLabel('Vybrať súbor zálohy').setInputFiles({
    name: 'zla-zaloha.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ schemaVersion: 99, data: {} })),
  })
  await expect(page.getByText('Túto verziu zálohy appka nepozná. Použi zálohu z tejto appky.')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
