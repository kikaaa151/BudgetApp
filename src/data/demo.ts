import { dueItems, paymentId } from '../core/cash'
import { addDays, periodFor, previousPeriods, type IsoDate } from '../core/period'
import { DEFAULT_CATEGORY_KEYS, DEFAULT_CATEGORY_SETUP, type DefaultCategoryKey } from '../core/types'
import type { AppData, CategoryRow, ExpenseRow, FixedRow } from './types'

export const DEMO_PAYDAY = 2

const CATEGORY_NAMES: Record<DefaultCategoryKey, string> = {
  food: 'Jedlo a potraviny',
  transport: 'Doprava',
  housing_other: 'Domácnosť',
  health: 'Zdravie',
  entertainment: 'Zábava',
  clothing: 'Oblečenie',
  other: 'Iné',
}

const MINIMUMS: Partial<Record<DefaultCategoryKey, number>> = { food: 30_000, transport: 6_000, health: 2_000 }

type Entry = [day: number, key: DefaultCategoryKey, cents: number, description: string]

const CURRENT: Entry[] = [
  [0, 'food', 6_412, 'Kaufland Slovenská republika v.o.s. Bratislava-Petržalka'],
  [0, 'transport', 4_870, 'Slovnaft čerpacia stanica Senecká cesta'],
  [1, 'food', 1_189, 'Obed s kolegami – Fach bistro'],
  [2, 'housing_other', 3_299, 'IKEA Bratislava – úložné boxy a vešiaky'],
  [3, 'food', 2_756, 'BILLA s.r.o. Obchodná'],
  [4, 'entertainment', 1_780, 'Cinema City Eurovea – 2 lístky'],
  [5, 'health', 1_155, 'BENU lekáreň – vitamín D a sirup'],
  [6, 'food', 4_318, 'LIDL SK s.r.o. Bratislava-Ružinov'],
  [7, 'transport', 1_650, 'ZSSK Bratislava – Žilina, 2. trieda'],
  [8, 'other', 1_350, 'Kaderníctvo Lucia – strih'],
  [9, 'food', 1_874, 'Wolt – Pho Bistro Obchodná'],
  [10, 'housing_other', 8_990, 'Oprava práčky – Elektroservis Ondrejka'],
  [11, 'food', 3_967, 'Tesco Extra Zlaté piesky'],
  [12, 'entertainment', 2_490, 'Koncert v KC Dunaj – vstupenka'],
  [14, 'food', 6_980, 'Kaufland – vianočný nákup'],
  [15, 'transport', 1_330, 'DPB mobilný lístok – mesačné doplnenie'],
  [16, 'food', 2_215, 'COOP Jednota Pezinok'],
  [17, 'other', 1_029, 'Slovenská pošta – doporučený list a známky'],
  [18, 'housing_other', 1_626, 'dm drogerie markt – čistiace prostriedky'],
  [19, 'entertainment', 1_910, 'Martinus.sk – kniha Krátke dejiny Slovenska'],
  [20, 'food', 3_390, 'Pekáreň Kolomaz a mäsiarstvo Gazdovský dvor'],
  [22, 'other', 1_899, 'Darček pre Martinu – kníhkupectvo Martinus'],
  [24, 'health', 1_235, 'Dr.Max lekáreň, Aupark'],
  [25, 'transport', 790, 'Bolt – jazda Hlavná stanica → Petržalka'],
  [25, 'food', 2_347, 'LIDL SK s.r.o. Bratislava-Ružinov'],
]

const POOLS: Record<DefaultCategoryKey, string[]> = {
  food: ['LIDL SK s.r.o. Bratislava-Ružinov', 'Kaufland Slovenská republika v.o.s.', 'BILLA s.r.o. Obchodná', 'Bolt Food – Bistro Medusa', 'Tesco Extra Zlaté piesky'],
  transport: ['OMV 4127 Trnava', 'Slovnaft čerpacia stanica Senecká cesta', 'DPB mobilný lístok 60 min', 'Parkovanie Eurovea'],
  housing_other: ['Hornbach – tesnenie a silikón', 'dm drogerie markt', 'IKEA Bratislava'],
  health: ['Dr.Max lekáreň, Aupark', 'Stomatológ – poplatok za ošetrenie'],
  entertainment: ['Steam – zľava na hru', 'KC Dunaj – drinky s kamošmi', 'Cinema City Aupark'],
  clothing: ['Deichmann – zimné topánky', 'H&M Avion Shopping Park', 'Reserved Nivy'],
  other: ['Packeta – zásielka', 'Slovenská pošta', 'Kaderníctvo Lucia – strih'],
}

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1_103_515_245 + 12_345) % 2_147_483_648
    return s / 2_147_483_648
  }
}

export function buildDemoData(today: IsoDate): AppData {
  const stamp = `${today}T08:00:00.000Z`
  const row = (id: string) => ({ id, updatedAt: stamp })
  const categories: CategoryRow[] = DEFAULT_CATEGORY_KEYS.map((key) => ({
    ...row(`demo-cat-${key}`),
    key,
    name: CATEGORY_NAMES[key],
    minCents: MINIMUMS[key] ?? 0,
    ...DEFAULT_CATEGORY_SETUP[key],
  }))
  const catId = (key: DefaultCategoryKey) => `demo-cat-${key}`
  const expense = (id: string, spentOn: IsoDate, key: DefaultCategoryKey, amountCents: number, description: string): ExpenseRow => ({
    ...row(id),
    amountCents,
    description,
    categoryId: catId(key),
    spentOn,
    source: 'manual',
    recurringId: null,
    importHash: null,
    accountId: amountCents < 1_500 && key === 'food' ? 'demo-acc-cash' : 'demo-acc-bank',
    balanceAt: null,
  })

  const current = periodFor(today, DEMO_PAYDAY)
  const fixed: FixedRow[] = [
    { ...row('demo-fix-rent'), name: 'Nájom 2-izbový byt, Ružinov', amountCents: 65_000, frequency: 'monthly', dueDay: 5, dueMonth: null },
    { ...row('demo-fix-energy'), name: 'Elektrina a plyn – ZSE', amountCents: 9_460, frequency: 'monthly', dueDay: 15, dueMonth: null },
    { ...row('demo-fix-internet'), name: 'Internet Orange Optik', amountCents: 1_990, frequency: 'monthly', dueDay: 20, dueMonth: null },
    { ...row('demo-fix-phone'), name: 'Mobil 4ka paušál', amountCents: 1_299, frequency: 'monthly', dueDay: 28, dueMonth: null },
    { ...row('demo-fix-loan'), name: 'Splátka telefónu', amountCents: 2_450, frequency: 'monthly', dueDay: 1, dueMonth: null },
    { ...row('demo-fix-insurance'), name: 'PZP a havarijné poistenie auta', amountCents: 31_200, frequency: 'yearly', dueDay: 10, dueMonth: 3 },
  ]
  const expenses: ExpenseRow[] = CURRENT.map(([day, key, cents, text], i) => [addDays(current.start, day), key, cents, text, i] as const)
    .filter(([date]) => date <= today)
    .map(([date, key, cents, text, i]) => expense(`demo-exp-c${i}`, date, key, cents, text))

  const random = seeded(42)
  const budgetShare: Record<DefaultCategoryKey, number> = {
    food: 52_000, transport: 15_000, housing_other: 9_000, health: 6_000, entertainment: 10_000, clothing: 6_000, other: 5_000,
  }
  previousPeriods(today, DEMO_PAYDAY, 6)
    .slice(0, 5)
    .forEach((period, p) => {
      for (const key of DEFAULT_CATEGORY_KEYS) {
        const pool = POOLS[key]
        const count = key === 'food' ? 9 : 2 + Math.floor(random() * 2)
        const total = Math.round(budgetShare[key] * (0.75 + random() * 0.45))
        for (let k = 0; k < count; k++) {
          const day = Math.floor(random() * (period.days - 1))
          const cents = Math.max(150, Math.round(total / count + (random() - 0.5) * 900))
          expenses.push(expense(`demo-exp-p${p}-${key}-${k}`, addDays(period.start, day), key, cents, pool[k % pool.length]!))
        }
      }
    })

  return {
    profile: {
      payday: DEMO_PAYDAY,
      savingsPct: 20,
      windfallSavingsPct: 70,
      onboardingDone: true,
      language: 'sk',
      createdAt: stamp,
      updatedAt: stamp,
    },
    income_sources: [
      { ...row('demo-inc-salary'), name: 'Mzda – Datalan a.s.', amountCents: 198_000, frequency: 'monthly', kind: 'regular' },
      { ...row('demo-inc-tutoring'), name: 'Doučovanie matematiky', amountCents: 17_000, frequency: 'monthly', kind: 'irregular' },
    ],
    income_receipts: [addDays(current.start, 5), addDays(current.start, 19)]
      .filter((date) => date <= today)
      .map((receivedOn, i) => ({
        ...row(`demo-rcpt-${i}`),
        sourceId: 'demo-inc-tutoring',
        amountCents: [12_000, 12_500][i]!,
        receivedOn,
        note: ['Doučovanie – Peter, 4 hodiny', 'Doučovanie – Ema, príprava na maturitu'][i]!,
        accountId: 'demo-acc-bank',
        balanceAt: null,
      })),
    accounts: [
      { ...row('demo-acc-bank'), name: 'Bežný účet Tatra banka', kind: 'bank', balanceCents: 61_240, asOf: stamp },
      { ...row('demo-acc-cash'), name: 'Hotovosť v peňaženke', kind: 'cash', balanceCents: 3_820, asOf: stamp },
    ],
    fixed_expenses: fixed,
    fixed_payments: dueItems(fixed, [], current, today)
      .filter((item) => item.dueDate < today)
      .map((item) => ({
        ...row(paymentId(item.fixedId, item.dueDate)),
        fixedId: item.fixedId,
        dueDate: item.dueDate,
        amountCents: item.amountCents,
        paidOn: item.dueDate,
        accountId: 'demo-acc-bank',
        balanceAt: null,
      })),
    categories,
    goals: [
      {
        ...row('demo-goal-reserve'),
        kind: 'reserve',
        name: 'Finančná rezerva',
        targetCents: 0,
        savedCents: 214_000,
        targetDate: null,
        reserveMonths: 6,
      },
      {
        ...row('demo-goal-trip'),
        kind: 'goal',
        name: 'Dovolenka Chorvátsko',
        targetCents: 120_000,
        savedCents: 0,
        targetDate: '2027-07-01',
        reserveMonths: null,
      },
    ],
    expenses,
    recurring_payments: [],
    classifier_corrections: [],
    period_closures: [],
  }
}
