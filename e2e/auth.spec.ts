import { expect, test } from '@playwright/test'
import { mockSupabase, PUBLISHABLE_KEY } from './supabaseMock'

test.use({ serviceWorkers: 'block' })

test('register → onboarding → add expense → data comes back from the account', async ({ page }) => {
  const mock = await mockSupabase(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })

  await page.goto('#/start')
  await page.getByRole('link', { name: 'Prihlásiť sa', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Prihlásiť sa' })).toBeVisible()
  await page.getByRole('link', { name: 'Vytvoriť účet' }).click()

  await expect(page.getByRole('heading', { name: 'Vytvoriť účet' })).toBeVisible()
  await button('Vytvoriť účet').click()
  await expect(page.getByText('Zadaj e-mail v tvare meno@domena.sk.')).toBeVisible()
  await expect(page.getByText('Heslo musí mať aspoň 8 znakov.')).toBeVisible()
  await expect(page.getByText('Na vytvorenie účtu potrebujeme tvoj súhlas. Označ políčko.')).toBeVisible()

  await page.getByLabel('E-mail').fill('jana@example.com')
  await page.getByLabel('Nové heslo').fill('dlhe-heslo-123')
  await page.getByLabel('Heslo znova').fill('dlhe-heslo-123')
  await page.getByRole('checkbox').check()
  await button('Vytvoriť účet').click()

  await expect(page.getByText('Krok 1 z 5')).toBeVisible()
  expect(mock.rpcCalls).toContain('materialize_my_recurring')

  await button('Ďalej').click()
  await button('Pridať príjem').click()
  await page.getByLabel('Názov').fill('Mzda')
  await page.getByLabel('Suma mesačne').fill('2 000')
  await button('Pridať príjem').click()
  await expect(page.getByText('2 000,00 €').first()).toBeVisible()
  await button('Ďalej').click()

  await expect(page.getByText('Krok 2 z 5')).toBeVisible()
  await page.getByLabel('Názov').fill('Nájom')
  await page.getByLabel('Suma mesačne').fill('650')
  await button('Pridať fixný výdavok').click()
  await button('Ďalej').click()

  await expect(page.getByText('Krok 3 z 5')).toBeVisible()
  await button('20 %').click()
  await button('Ďalej').click()
  await expect(page.getByText('Krok 4 z 5')).toBeVisible()
  await button('Preskočiť').click()
  await expect(page.getByText('Krok 5 z 5')).toBeVisible()
  await button('Dokončiť').click()

  await page.waitForURL(/#\/dashboard/)
  await page.getByRole('button', { name: 'Pridať výdavok' }).filter({ visible: true }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Suma').fill('12,40')
  await dialog.getByLabel('Popis').fill('Lidl potraviny na víkend')
  await expect(dialog.getByRole('radio', { name: 'Jedlo a potraviny' })).toBeChecked()
  await dialog.getByRole('button', { name: 'Pridať výdavok' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Lidl potraviny na víkend')).toBeVisible()

  await expect.poll(() => mock.tables.get('expenses')?.length ?? 0).toBe(1)
  await expect(page.getByRole('status').filter({ hasText: 'Uložené v účte' })).toBeVisible()
  const expense = mock.tables.get('expenses')![0]!
  expect(expense).toMatchObject({ amount_cents: 1240, description: 'Lidl potraviny na víkend', source: 'manual', user_id: expect.any(String) })
  expect(expense.spent_on).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  expect(Object.keys(expense).filter((k) => /[A-Z]/.test(k))).toEqual([])
  expect(mock.tables.get('profiles')).toEqual([expect.objectContaining({ onboarding_done: true, savings_pct: 20 })])

  // Drop the local cache so the reload has to pull everything from the (mock) server.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase('budgetapp')
        request.onsuccess = () => resolve()
        request.onerror = () => reject(request.error)
      }),
  )
  await page.reload()
  await expect(page.getByText('Lidl potraviny na víkend')).toBeVisible()
  await expect(page.getByText('12,40 €').first()).toBeVisible()

  expect(mock.requests.length).toBeGreaterThan(5)
  for (const request of mock.requests) {
    const headers = await request.allHeaders()
    expect(headers.apikey, request.url()).toBe(PUBLISHABLE_KEY)
    expect(Object.values(headers).join(' ')).not.toMatch(/sb_secret|service_role/)
  }
})

test('login shows field errors and a clear message when GitHub sign-in is off', async ({ page }) => {
  await mockSupabase(page)
  await page.goto('#/login')
  await page.getByLabel('E-mail').fill('nikto@example.com')
  await page.getByLabel('Heslo', { exact: true }).fill('zle-heslo')
  await page.getByRole('button', { name: 'Prihlásiť sa', exact: true }).click()
  await expect(page.getByText('E-mail alebo heslo nesedí.', { exact: false })).toBeVisible()

  await page.getByRole('button', { name: 'Pokračovať cez GitHub' }).click()
  await expect(page.getByText('Prihlásenie cez GitHub ešte nie je zapnuté. Použi e-mail a heslo.')).toBeVisible()
})
