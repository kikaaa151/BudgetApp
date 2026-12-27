import { expect, test } from '@playwright/test'

test('theme toggle cycles system → light → dark and stays in sync with settings', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('#/start')
  await page.getByRole('button', { name: 'Vyskúšať s ukážkovými dátami' }).click()
  await page.waitForURL(/#\/dashboard/)

  const toggle = page.getByRole('button', { name: /^Farebný režim:/ }).filter({ visible: true }).first()
  const html = page.locator('html')
  await expect(toggle).toHaveAccessibleName(/Podľa systému/)
  await expect(html).not.toHaveClass(/dark/)

  await toggle.click()
  await expect(toggle).toHaveAccessibleName(/Farebný režim: Svetlý/)
  await expect(html).not.toHaveClass(/dark/)

  await toggle.click()
  await expect(toggle).toHaveAccessibleName(/Farebný režim: Tmavý/)
  await expect(html).toHaveClass(/dark/)

  await page.goto('#/settings/appearance')
  await expect(page.getByRole('radio', { name: 'Tmavý' })).toBeChecked()
  await page.reload()
  await expect(html).toHaveClass(/dark/)
})
