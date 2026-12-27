import { expect, test, type Page } from '@playwright/test'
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

  await expect(page.getByText('Krok 1 z 6')).toBeVisible()
  expect(mock.rpcCalls).toContain('materialize_my_recurring')

  await button('Ďalej').click()
  await button('Pridať príjem').click()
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

test('register page signs up with GitHub through the Supabase authorize endpoint', async ({ page }) => {
  await mockSupabase(page)
  await fakeAuth(page, '/auth/v1/settings*', 200, { external: { email: true, github: true, google: true } })
  let authorize = null as URL | null
  await page.route(`${SUPABASE}/auth/v1/authorize*`, (route) => {
    authorize = new URL(route.request().url())
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>GitHub</p>' })
  })

  await page.goto('#/start')
  await expect(page.getByRole('link', { name: 'Prihlásiť sa', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Vytvoriť účet', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Vytvoriť účet' })).toBeVisible()
  const appUrl = await page.evaluate(() => `${window.location.origin}${window.location.pathname}`)

  await expect(page.getByRole('button', { name: 'Zaregistrovať sa cez Google' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'zásadami ochrany údajov' })).toHaveAttribute('href', '#/privacy')
  await page.getByRole('button', { name: 'Zaregistrovať sa cez GitHub' }).click()

  await expect.poll(() => authorize?.searchParams.get('provider')).toBe('github')
  expect(authorize!.searchParams.get('redirect_to')).toBe(appUrl)
})

const SUPABASE = 'https://mock-supabase.test'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Expose-Headers': '*',
}

async function fakeAuth(page: Page, path: string, status: number, body: unknown) {
  let calls = 0
  await page.route(`${SUPABASE}${path}`, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    calls++
    return route.fulfill({
      status,
      headers: { ...CORS, 'Content-Type': 'application/json', 'X-Supabase-Api-Version': '2024-01-01' },
      body: JSON.stringify(body),
    })
  })
  return () => calls
}

const RATE_LIMIT = { code: 'over_email_send_rate_limit', error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' }

test('sign-up that needs confirmation: e-mail panel, 60 s resend cooldown, rate-limit message', async ({ page }) => {
  await page.clock.install()
  await mockSupabase(page)
  const now = new Date().toISOString()
  await fakeAuth(page, '/auth/v1/signup*', 200, {
    id: '00000000-0000-4000-8000-000000000001',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'jana@example.com',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    identities: [{ id: '1' }],
    created_at: now,
    updated_at: now,
  })
  const resends = await fakeAuth(page, '/auth/v1/resend*', 429, RATE_LIMIT)

  await page.goto('#/register')
  await page.getByLabel('E-mail').fill('jana@example.com')
  await page.getByLabel('Nové heslo').fill('dlhe-heslo-123')
  await page.getByLabel('Heslo znova').fill('dlhe-heslo-123')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Vytvoriť účet', exact: true }).click()

  await expect(page.getByText('Poslali sme e-mail na jana@example.com.')).toBeVisible()
  await expect(page.getByText('Môže prísť aj o niekoľko minút. Pozri aj priečinok Spam alebo Promo akcie.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Poslať znova (60 s)' })).toBeDisabled()

  await page.clock.runFor(30_000)
  await expect(page.getByRole('button', { name: 'Poslať znova (30 s)' })).toBeDisabled()
  await page.clock.runFor(31_000)
  const resend = page.getByRole('button', { name: 'Poslať znova', exact: true })
  await expect(resend).toBeEnabled()
  await resend.click()
  await expect(page.getByText('E-mailov sme poslali priveľa. Skús to znova o hodinu, alebo sa prihlás cez GitHub.')).toBeVisible()
  await expect(resend).toBeDisabled()
  expect(resends()).toBe(1)
})

test('login with an unconfirmed e-mail offers to resend the confirmation', async ({ page }) => {
  await mockSupabase(page)
  await fakeAuth(page, '/auth/v1/token*', 400, { code: 'email_not_confirmed', error_code: 'email_not_confirmed', msg: 'Email not confirmed' })
  const resends = await fakeAuth(page, '/auth/v1/resend*', 200, {})

  await page.goto('#/login')
  await page.getByLabel('E-mail').fill('jana@example.com')
  await page.getByLabel('Heslo', { exact: true }).fill('dlhe-heslo-123')
  await page.getByRole('button', { name: 'Prihlásiť sa', exact: true }).click()
  await expect(page.getByText('E-mail ešte nie je potvrdený.', { exact: false })).toBeVisible()

  await page.getByRole('button', { name: 'Poslať potvrdzovací e-mail znova', exact: true }).click()
  await expect(page.getByText('E-mail sme poslali znova.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Poslať potvrdzovací e-mail znova \(\d+ s\)$/ })).toBeDisabled()
  expect(resends()).toBe(1)
})
